pragma solidity ^0.8.24;
import { FHE, euint32, ebool } from "@fhevm/solidity/lib/FHE.sol";
import { SepoliaConfig } from "@fhevm/solidity/config/ZamaConfig.sol";

contract MadLibsFHE is SepoliaConfig {
    using FHE for euint32;
    using FHE for ebool;

    error NotOwner();
    error NotProvider();
    error Paused();
    error CooldownActive();
    error BatchClosed();
    error BatchNotClosed();
    error InvalidBatchId();
    error WordSlotFull();
    error InvalidWordType();
    error ReplayDetected();
    error StateMismatch();
    error InvalidProof();
    error NotInitialized();

    enum WordType {
        Noun,
        Verb,
        Adjective,
        Adverb,
        Number
    }

    struct DecryptionContext {
        uint256 batchId;
        bytes32 stateHash;
        bool processed;
    }

    struct Batch {
        uint256 id;
        bool isOpen;
        uint256 numNouns;
        uint256 numVerbs;
        uint256 numAdjectives;
        uint256 numAdverbs;
        uint256 numNumbers;
        mapping(uint256 => euint32) nouns;
        mapping(uint256 => euint32) verbs;
        mapping(uint256 => euint32) adjectives;
        mapping(uint256 => euint32) adverbs;
        mapping(uint256 => euint32) numbers;
    }

    struct StoryTemplate {
        uint256 nounSlot1;
        uint256 verbSlot1;
        uint256 adjectiveSlot1;
        uint256 adverbSlot1;
        uint256 numberSlot1;
    }

    address public owner;
    mapping(address => bool) public providers;
    bool public paused;
    mapping(address => uint256) public lastSubmissionTime;
    mapping(address => uint256) public lastDecryptionRequestTime;
    uint256 public cooldownSeconds = 60;

    uint256 public currentBatchId = 1;
    mapping(uint256 => Batch) public batches;
    mapping(uint256 => DecryptionContext) public decryptionContexts;

    uint256 public constant MAX_WORDS_PER_TYPE = 5;

    event OwnershipTransferred(address indexed oldOwner, address indexed newOwner);
    event ProviderAdded(address indexed provider);
    event ProviderRemoved(address indexed provider);
    event PauseToggled(bool paused);
    event CooldownSet(uint256 oldCooldown, uint256 newCooldown);
    event BatchOpened(uint256 indexed batchId);
    event BatchClosed(uint256 indexed batchId);
    event WordSubmitted(address indexed provider, uint256 indexed batchId, WordType wordType, uint256 slot);
    event DecryptionRequested(uint256 indexed requestId, uint256 indexed batchId, bytes32 stateHash);
    event StoryRevealed(uint256 indexed requestId, uint256 indexed batchId, uint256 noun, uint256 verb, uint256 adjective, uint256 adverb, uint256 number);

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    modifier onlyProvider() {
        if (!providers[msg.sender]) revert NotProvider();
        _;
    }

    modifier whenNotPaused() {
        if (paused) revert Paused();
        _;
    }

    modifier submissionCooldown(address submitter) {
        if (block.timestamp < lastSubmissionTime[submitter] + cooldownSeconds) {
            revert CooldownActive();
        }
        _;
    }

    modifier decryptionCooldown(address requester) {
        if (block.timestamp < lastDecryptionRequestTime[requester] + cooldownSeconds) {
            revert CooldownActive();
        }
        _;
    }

    constructor() {
        owner = msg.sender;
        providers[owner] = true;
        emit ProviderAdded(owner);
        _openNewBatch();
    }

    function transferOwnership(address newOwner) external onlyOwner {
        address oldOwner = owner;
        owner = newOwner;
        emit OwnershipTransferred(oldOwner, newOwner);
    }

    function addProvider(address provider) external onlyOwner {
        providers[provider] = true;
        emit ProviderAdded(provider);
    }

    function removeProvider(address provider) external onlyOwner {
        providers[provider] = false;
        emit ProviderRemoved(provider);
    }

    function setPaused(bool _paused) external onlyOwner {
        paused = _paused;
        emit PauseToggled(_paused);
    }

    function setCooldownSeconds(uint256 newCooldown) external onlyOwner {
        uint256 oldCooldown = cooldownSeconds;
        cooldownSeconds = newCooldown;
        emit CooldownSet(oldCooldown, newCooldown);
    }

    function openNewBatch() external onlyOwner whenNotPaused {
        _closeCurrentBatch();
        _openNewBatch();
    }

    function _openNewBatch() internal {
        Batch storage newBatch = batches[currentBatchId];
        newBatch.id = currentBatchId;
        newBatch.isOpen = true;
        emit BatchOpened(currentBatchId);
    }

    function _closeCurrentBatch() internal {
        if (batches[currentBatchId].id != currentBatchId) revert InvalidBatchId();
        batches[currentBatchId].isOpen = false;
        emit BatchClosed(currentBatchId);
        currentBatchId++;
    }

    function submitWord(
        WordType wordType,
        uint256 encryptedWord
    ) external onlyProvider whenNotPaused submissionCooldown(msg.sender) {
        if (!batches[currentBatchId].isOpen) revert BatchClosed();
        Batch storage currentBatch = batches[currentBatchId];

        _initIfNeeded();

        euint32 memory wordEnc = FHE.asEuint32(encryptedWord);

        if (wordType == WordType.Noun) {
            if (currentBatch.numNouns >= MAX_WORDS_PER_TYPE) revert WordSlotFull();
            currentBatch.nouns[currentBatch.numNouns] = wordEnc;
            currentBatch.numNouns++;
        } else if (wordType == WordType.Verb) {
            if (currentBatch.numVerbs >= MAX_WORDS_PER_TYPE) revert WordSlotFull();
            currentBatch.verbs[currentBatch.numVerbs] = wordEnc;
            currentBatch.numVerbs++;
        } else if (wordType == WordType.Adjective) {
            if (currentBatch.numAdjectives >= MAX_WORDS_PER_TYPE) revert WordSlotFull();
            currentBatch.adjectives[currentBatch.numAdjectives] = wordEnc;
            currentBatch.numAdjectives++;
        } else if (wordType == WordType.Adverb) {
            if (currentBatch.numAdverbs >= MAX_WORDS_PER_TYPE) revert WordSlotFull();
            currentBatch.adverbs[currentBatch.numAdverbs] = wordEnc;
            currentBatch.numAdverbs++;
        } else if (wordType == WordType.Number) {
            if (currentBatch.numNumbers >= MAX_WORDS_PER_TYPE) revert WordSlotFull();
            currentBatch.numNumbers[currentBatch.numNumbers] = wordEnc;
            currentBatch.numNumbers++;
        } else {
            revert InvalidWordType();
        }
        lastSubmissionTime[msg.sender] = block.timestamp;
        emit WordSubmitted(msg.sender, currentBatchId, wordType, currentBatch.numNouns + currentBatch.numVerbs + currentBatch.numAdjectives + currentBatch.numAdverbs + currentBatch.numNumbers - 1);
    }

    function generateStory() external whenNotPaused decryptionCooldown(msg.sender) {
        if (batches[currentBatchId].isOpen) revert BatchNotClosed();
        if (batches[currentBatchId].numNouns == 0 ||
            batches[currentBatchId].numVerbs == 0 ||
            batches[currentBatchId].numAdjectives == 0 ||
            batches[currentBatchId].numAdverbs == 0 ||
            batches[currentBatchId].numNumbers == 0) {
            revert InvalidBatchId(); // Or a more specific error like "InsufficientWords"
        }

        _initIfNeeded();

        Batch storage currentBatch = batches[currentBatchId];
        euint32 memory nounEnc = currentBatch.nouns[0];
        euint32 memory verbEnc = currentBatch.verbs[0];
        euint32 memory adjEnc = currentBatch.adjectives[0];
        euint32 memory advEnc = currentBatch.adverbs[0];
        euint32 memory numEnc = currentBatch.numbers[0];

        euint32 memory nounEncPlusOne = nounEnc.add(1);
        euint32 memory verbEncPlusOne = verbEnc.add(1);
        euint32 memory adjEncPlusOne = adjEnc.add(1);
        euint32 memory advEncPlusOne = advEnc.add(1);
        euint32 memory numEncPlusOne = numEnc.add(1);

        euint32 memory finalNoun = nounEnc.mul(2);
        euint32 memory finalVerb = verbEnc.mul(2);
        euint32 memory finalAdjective = adjEnc.mul(2);
        euint32 memory finalAdverb = advEnc.mul(2);
        euint32 memory finalNumber = numEnc.mul(2);

        bytes32[] memory cts = new bytes32[](5);
        cts[0] = finalNoun.toBytes32();
        cts[1] = finalVerb.toBytes32();
        cts[2] = finalAdjective.toBytes32();
        cts[3] = finalAdverb.toBytes32();
        cts[4] = finalNumber.toBytes32();

        bytes32 stateHash = keccak256(abi.encode(cts, address(this)));
        uint256 requestId = FHE.requestDecryption(cts, this.myCallback.selector);

        decryptionContexts[requestId] = DecryptionContext({
            batchId: currentBatchId,
            stateHash: stateHash,
            processed: false
        });

        lastDecryptionRequestTime[msg.sender] = block.timestamp;
        emit DecryptionRequested(requestId, currentBatchId, stateHash);
    }

    function myCallback(
        uint256 requestId,
        bytes memory cleartexts,
        bytes memory proof
    ) public {
        if (decryptionContexts[requestId].processed) revert ReplayDetected();

        Batch storage batch = batches[decryptionContexts[requestId].batchId];
        euint32 memory nounEnc = batch.nouns[0];
        euint32 memory verbEnc = batch.verbs[0];
        euint32 memory adjEnc = batch.adjectives[0];
        euint32 memory advEnc = batch.adverbs[0];
        euint32 memory numEnc = batch.numbers[0];

        euint32 memory nounEncPlusOne = nounEnc.add(1);
        euint32 memory verbEncPlusOne = verbEnc.add(1);
        euint32 memory adjEncPlusOne = adjEnc.add(1);
        euint32 memory advEncPlusOne = advEnc.add(1);
        euint32 memory numEncPlusOne = numEnc.add(1);

        euint32 memory finalNoun = nounEnc.mul(2);
        euint32 memory finalVerb = verbEnc.mul(2);
        euint32 memory finalAdjective = adjEnc.mul(2);
        euint32 memory finalAdverb = advEnc.mul(2);
        euint32 memory finalNumber = numEnc.mul(2);

        bytes32[] memory currentCts = new bytes32[](5);
        currentCts[0] = finalNoun.toBytes32();
        currentCts[1] = finalVerb.toBytes32();
        currentCts[2] = finalAdjective.toBytes32();
        currentCts[3] = finalAdverb.toBytes32();
        currentCts[4] = finalNumber.toBytes32();

        bytes32 currentStateHash = keccak256(abi.encode(currentCts, address(this)));
        if (currentStateHash != decryptionContexts[requestId].stateHash) {
            revert StateMismatch();
        }

        FHE.checkSignatures(requestId, cleartexts, proof);

        uint256 noun = abi.decode(cleartexts[0:32], (uint256));
        uint256 verb = abi.decode(cleartexts[32:64], (uint256));
        uint256 adjective = abi.decode(cleartexts[64:96], (uint256));
        uint256 adverb = abi.decode(cleartexts[96:128], (uint256));
        uint256 number = abi.decode(cleartexts[128:160], (uint256));

        decryptionContexts[requestId].processed = true;
        emit StoryRevealed(requestId, decryptionContexts[requestId].batchId, noun, verb, adjective, adverb, number);
    }

    function _hashCiphertexts(bytes32[] memory cts) internal view returns (bytes32) {
        return keccak256(abi.encode(cts, address(this)));
    }

    function _initIfNeeded() internal {
        if (!FHE.isInitialized()) {
            FHE.initialize();
        }
    }

    function _requireInitialized() internal view {
        if (!FHE.isInitialized()) {
            revert NotInitialized();
        }
    }
}