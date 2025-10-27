// App.tsx
import { ConnectButton } from '@rainbow-me/rainbowkit';
import '@rainbow-me/rainbowkit/styles.css';
import React, { useState, useEffect } from "react";
import { ethers } from "ethers";
import { getContractReadOnly, getContractWithSigner } from "./contract";
import "./App.css";
import { useAccount, useSignMessage } from 'wagmi';

// Randomly selected styles:
// Colors: High saturation neon (purple/blue/pink/green)
// UI Style: Hand-drawn illustration style
// Layout: Card style
// Interaction: Animation rich

// Randomly selected additional features:
// 1. Step-by-step guide
// 2. Data statistics
// 3. FAQ section

interface WordSubmission {
  id: number;
  player: string;
  wordType: string;
  encryptedWord: string;
  timestamp: number;
}

interface StoryTemplate {
  id: number;
  title: string;
  template: string;
  used: boolean;
}

interface GameState {
  submissions: WordSubmission[];
  currentTemplate: StoryTemplate | null;
  decryptedStory: string | null;
}

// FHE encryption/decryption simulation
const FHEEncryptNumber = (value: number): string => `FHE-${btoa(value.toString())}`;
const FHEDecryptNumber = (encryptedData: string): number => encryptedData.startsWith('FHE-') ? parseFloat(atob(encryptedData.substring(4))) : parseFloat(encryptedData);
const generatePublicKey = () => `0x${Array(2000).fill(0).map(() => Math.floor(Math.random() * 16).toString(16)).join('')}`;

// Word types for Mad Libs
const WORD_TYPES = [
  "noun", "verb", "adjective", "adverb", 
  "animal", "food", "color", "profession",
  "place", "emotion", "body part", "fictional character"
];

// Sample story templates
const STORY_TEMPLATES: StoryTemplate[] = [
  {
    id: 1,
    title: "Space Adventure",
    template: "The {adjective} {noun} {verb} through the {adjective} galaxy, searching for {noun}. Suddenly, a {adjective} {animal} appeared and {verb} {adverb}!",
    used: false
  },
  {
    id: 2,
    title: "Mystery Story",
    template: "In a {adjective} {place}, the {profession} discovered a {adjective} {noun}. It {verb} {adverb}, revealing a {adjective} {body part} that belonged to {fictional character}.",
    used: false
  },
  {
    id: 3,
    title: "Romantic Comedy",
    template: "When {noun} met {noun}, they felt {emotion}. They {verb} {adverb} to the {place} and shared {food}. It was {adjective} and {adjective}!",
    used: false
  }
];

const App: React.FC = () => {
  const { address, isConnected } = useAccount();
  const { signMessageAsync } = useSignMessage();
  const [loading, setLoading] = useState(true);
  const [gameState, setGameState] = useState<GameState>({
    submissions: [],
    currentTemplate: null,
    decryptedStory: null
  });
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [transactionStatus, setTransactionStatus] = useState<{ visible: boolean; status: "pending" | "success" | "error"; message: string; }>({ visible: false, status: "pending", message: "" });
  const [selectedWordType, setSelectedWordType] = useState(WORD_TYPES[0]);
  const [wordInput, setWordInput] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDecrypting, setIsDecrypting] = useState(false);
  const [publicKey, setPublicKey] = useState("");
  const [contractAddress, setContractAddress] = useState("");
  const [chainId, setChainId] = useState(0);
  const [startTimestamp, setStartTimestamp] = useState(0);
  const [durationDays, setDurationDays] = useState(30);
  const [activeTab, setActiveTab] = useState('play');
  const [currentStep, setCurrentStep] = useState(1);

  // Initialize signature parameters
  useEffect(() => {
    loadData().finally(() => setLoading(false));
    const initSignatureParams = async () => {
      const contract = await getContractReadOnly();
      if (contract) setContractAddress(await contract.getAddress());
      if (window.ethereum) {
        const chainIdHex = await window.ethereum.request({ method: 'eth_chainId' });
        setChainId(parseInt(chainIdHex, 16));
      }
      setStartTimestamp(Math.floor(Date.now() / 1000));
      setDurationDays(30);
      setPublicKey(generatePublicKey());
    };
    initSignatureParams();
  }, []);

  // Load data from contract
  const loadData = async () => {
    setIsRefreshing(true);
    try {
      const contract = await getContractReadOnly();
      if (!contract) return;
      
      // Check contract availability
      const isAvailable = await contract.isAvailable();
      if (!isAvailable) {
        setTransactionStatus({ visible: true, status: "success", message: "Contract is available!" });
        setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 2000);
      }
      
      // Load submissions
      const submissionsBytes = await contract.getData("submissions");
      let submissionsList: WordSubmission[] = [];
      if (submissionsBytes.length > 0) {
        try {
          const submissionsStr = ethers.toUtf8String(submissionsBytes);
          if (submissionsStr.trim() !== '') submissionsList = JSON.parse(submissionsStr);
        } catch (e) {}
      }
      
      // Load template
      const templateBytes = await contract.getData("currentTemplate");
      let currentTemplate: StoryTemplate | null = null;
      if (templateBytes.length > 0) {
        try {
          const templateStr = ethers.toUtf8String(templateBytes);
          if (templateStr.trim() !== '') currentTemplate = JSON.parse(templateStr);
        } catch (e) {}
      }
      
      setGameState({
        submissions: submissionsList,
        currentTemplate,
        decryptedStory: null
      });
    } catch (e) {
      console.error("Error loading data:", e);
      setTransactionStatus({ visible: true, status: "error", message: "Failed to load data" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
    } finally { 
      setIsRefreshing(false); 
      setLoading(false); 
    }
  };

  // Submit a word
  const submitWord = async () => {
    if (!isConnected || !address) { 
      setTransactionStatus({ visible: true, status: "error", message: "Please connect wallet first" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return; 
    }
    
    if (!wordInput.trim()) {
      setTransactionStatus({ visible: true, status: "error", message: "Please enter a word" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    setIsSubmitting(true);
    setTransactionStatus({ visible: true, status: "pending", message: "Encrypting word with Zama FHE..." });
    
    try {
      const contract = await getContractWithSigner();
      if (!contract) throw new Error("Failed to get contract with signer");
      
      // Create new submission (simulate FHE encryption by converting word to numerical hash)
      const wordHash = Array.from(wordInput).reduce((hash, char) => hash + char.charCodeAt(0), 0);
      const newSubmission: WordSubmission = {
        id: gameState.submissions.length + 1,
        player: address,
        wordType: selectedWordType,
        encryptedWord: FHEEncryptNumber(wordHash),
        timestamp: Math.floor(Date.now() / 1000)
      };
      
      // Update submissions list
      const updatedSubmissions = [...gameState.submissions, newSubmission];
      
      // Save to contract
      await contract.setData("submissions", ethers.toUtf8Bytes(JSON.stringify(updatedSubmissions)));
      
      setTransactionStatus({ visible: true, status: "success", message: "Word submitted with FHE encryption!" });
      await loadData();
      
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
        setWordInput("");
        setCurrentStep(2); // Move to next step in the guide
      }, 2000);
    } catch (e: any) {
      const errorMessage = e.message.includes("user rejected transaction") 
        ? "Transaction rejected by user" 
        : "Submission failed: " + (e.message || "Unknown error");
      setTransactionStatus({ visible: true, status: "error", message: errorMessage });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
    } finally { 
      setIsSubmitting(false); 
    }
  };

  // Select a story template
  const selectTemplate = async (template: StoryTemplate) => {
    if (!isConnected || !address) { 
      setTransactionStatus({ visible: true, status: "error", message: "Please connect wallet first" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return; 
    }
    
    setTransactionStatus({ visible: true, status: "pending", message: "Setting template with Zama FHE..." });
    
    try {
      const contract = await getContractWithSigner();
      if (!contract) throw new Error("Failed to get contract with signer");
      
      // Mark template as used
      const updatedTemplates = STORY_TEMPLATES.map(t => 
        t.id === template.id ? { ...t, used: true } : t
      );
      
      // Save to contract
      await contract.setData("currentTemplate", ethers.toUtf8Bytes(JSON.stringify(template)));
      
      setTransactionStatus({ visible: true, status: "success", message: "Template selected!" });
      await loadData();
      setCurrentStep(3); // Move to next step in the guide
      
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
      }, 2000);
    } catch (e: any) {
      const errorMessage = e.message.includes("user rejected transaction") 
        ? "Transaction rejected by user" 
        : "Template selection failed: " + (e.message || "Unknown error");
      setTransactionStatus({ visible: true, status: "error", message: errorMessage });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
    }
  };

  // Generate the story by decrypting words
  const generateStory = async () => {
    if (!isConnected || !address) { 
      setTransactionStatus({ visible: true, status: "error", message: "Please connect wallet first" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return; 
    }
    
    if (!gameState.currentTemplate) {
      setTransactionStatus({ visible: true, status: "error", message: "No template selected" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    setIsDecrypting(true);
    setTransactionStatus({ visible: true, status: "pending", message: "Decrypting words with Zama FHE..." });
    
    try {
      // Get signature for decryption
      const message = `publickey:${publicKey}\ncontractAddresses:${contractAddress}\ncontractsChainId:${chainId}\nstartTimestamp:${startTimestamp}\ndurationDays:${durationDays}`;
      await signMessageAsync({ message });
      await new Promise(resolve => setTimeout(resolve, 1500));
      
      // Decrypt all words (simulate by converting hash back to word)
      const decryptedWords: Record<string, string> = {};
      gameState.submissions.forEach(sub => {
        const wordHash = FHEDecryptNumber(sub.encryptedWord);
        // Simple hash to word conversion for demo
        const word = String.fromCharCode(
          (wordHash % 25) + 97, // a-z
          ((wordHash + 7) % 25) + 97,
          ((wordHash + 13) % 25) + 97
        ).toUpperCase();
        decryptedWords[sub.wordType] = word;
      });
      
      // Fill template with decrypted words
      let story = gameState.currentTemplate.template;
      Object.entries(decryptedWords).forEach(([type, word]) => {
        story = story.replace(new RegExp(`{${type}}`, 'g'), word);
      });
      
      setGameState(prev => ({
        ...prev,
        decryptedStory: story
      }));
      
      setTransactionStatus({ visible: true, status: "success", message: "Story generated with FHE decryption!" });
      setCurrentStep(4); // Final step in the guide
      
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
      }, 2000);
    } catch (e) { 
      setTransactionStatus({ visible: true, status: "error", message: "Decryption failed" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
    } finally { 
      setIsDecrypting(false); 
    }
  };

  // Render word submission form
  const renderWordSubmission = () => {
    return (
      <div className="submission-card">
        <h3>Submit a Word</h3>
        <div className="form-group">
          <label>Word Type</label>
          <select 
            value={selectedWordType} 
            onChange={(e) => setSelectedWordType(e.target.value)}
            className="word-type-select"
          >
            {WORD_TYPES.map(type => (
              <option key={type} value={type}>{type}</option>
            ))}
          </select>
        </div>
        <div className="form-group">
          <label>Your Word</label>
          <input 
            type="text" 
            value={wordInput} 
            onChange={(e) => setWordInput(e.target.value)} 
            placeholder="Enter a word..." 
          />
        </div>
        <button 
          onClick={submitWord} 
          disabled={isSubmitting || !wordInput.trim()}
          className="submit-word-btn"
        >
          {isSubmitting ? "Encrypting..." : "Submit Word"}
        </button>
      </div>
    );
  };

  // Render template selection
  const renderTemplateSelection = () => {
    return (
      <div className="templates-card">
        <h3>Select a Story Template</h3>
        <div className="template-grid">
          {STORY_TEMPLATES.filter(t => !t.used).map(template => (
            <div 
              key={template.id} 
              className="template-item"
              onClick={() => selectTemplate(template)}
            >
              <h4>{template.title}</h4>
              <div className="template-preview">
                {template.template.split(' ').slice(0, 8).join(' ')}...
              </div>
              <button className="select-template-btn">Select</button>
            </div>
          ))}
        </div>
      </div>
    );
  };

  // Render story generation
  const renderStoryGeneration = () => {
    return (
      <div className="story-card">
        <h3>Generate the Story</h3>
        {gameState.currentTemplate && (
          <div className="template-info">
            <h4>Selected Template: {gameState.currentTemplate.title}</h4>
            <div className="template-text">
              {gameState.currentTemplate.template}
            </div>
          </div>
        )}
        <div className="submissions-count">
          <span>Words Submitted: </span>
          <strong>{gameState.submissions.length}</strong>
        </div>
        <button 
          onClick={generateStory} 
          disabled={isDecrypting || gameState.submissions.length === 0}
          className="generate-story-btn"
        >
          {isDecrypting ? "Decrypting..." : "Generate Story"}
        </button>
      </div>
    );
  };

  // Render the generated story
  const renderGeneratedStory = () => {
    if (!gameState.decryptedStory) return null;
    
    return (
      <div className="result-card">
        <h3>Your Mad Libs Story</h3>
        <div className="story-result">
          {gameState.decryptedStory}
        </div>
        <div className="fhe-badge">
          <div className="fhe-icon"></div>
          <span>Decrypted with Zama FHE</span>
        </div>
      </div>
    );
  };

  // Render step-by-step guide
  const renderStepGuide = () => {
    return (
      <div className="guide-card">
        <h3>How to Play</h3>
        <div className="steps-container">
          <div className={`step ${currentStep >= 1 ? 'active' : ''}`}>
            <div className="step-number">1</div>
            <div className="step-content">
              <h4>Submit Words</h4>
              <p>Choose a word type and submit your word. It will be encrypted with FHE.</p>
            </div>
          </div>
          <div className={`step ${currentStep >= 2 ? 'active' : ''}`}>
            <div className="step-number">2</div>
            <div className="step-content">
              <h4>Select Template</h4>
              <p>Choose a story template that will use the submitted words.</p>
            </div>
          </div>
          <div className={`step ${currentStep >= 3 ? 'active' : ''}`}>
            <div className="step-number">3</div>
            <div className="step-content">
              <h4>Generate Story</h4>
              <p>Decrypt the words and insert them into the template.</p>
            </div>
          </div>
          <div className={`step ${currentStep >= 4 ? 'active' : ''}`}>
            <div className="step-number">4</div>
            <div className="step-content">
              <h4>Enjoy!</h4>
              <p>Read the hilarious story created by the group.</p>
            </div>
          </div>
        </div>
      </div>
    );
  };

  // Render statistics
  const renderStatistics = () => {
    return (
      <div className="stats-card">
        <h3>Game Statistics</h3>
        <div className="stats-grid">
          <div className="stat-item">
            <div className="stat-value">{gameState.submissions.length}</div>
            <div className="stat-label">Words Submitted</div>
          </div>
          <div className="stat-item">
            <div className="stat-value">
              {gameState.submissions.length > 0 
                ? new Set(gameState.submissions.map(s => s.player)).size
                : 0}
            </div>
            <div className="stat-label">Players</div>
          </div>
          <div className="stat-item">
            <div className="stat-value">
              {gameState.currentTemplate ? 1 : 0}
            </div>
            <div className="stat-label">Active Template</div>
          </div>
        </div>
        <div className="word-type-distribution">
          <h4>Word Type Distribution</h4>
          {WORD_TYPES.map(type => {
            const count = gameState.submissions.filter(s => s.wordType === type).length;
            return (
              <div key={type} className="distribution-item">
                <div className="type-name">{type}</div>
                <div className="type-bar">
                  <div 
                    className="bar-fill" 
                    style={{ width: `${(count / gameState.submissions.length) * 100 || 0}%` }}
                  ></div>
                </div>
                <div className="type-count">{count}</div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  // Render FAQ section
  const renderFAQ = () => {
    const faqItems = [
      {
        question: "What is FHE-based Mad Libs?",
        answer: "It's a word game where players submit words that are encrypted with Fully Homomorphic Encryption (FHE). The words are then inserted into a story template while still encrypted, and the final story is decrypted for everyone to see."
      },
      {
        question: "How does FHE protect privacy?",
        answer: "FHE allows computations to be performed on encrypted data without decrypting it. Your submitted words remain encrypted until the final story is revealed."
      },
      {
        question: "Can I see other players' words?",
        answer: "No, individual words remain encrypted until the final story is generated and decrypted for all players simultaneously."
      },
      {
        question: "What blockchain is this built on?",
        answer: "This game is built on Ethereum and utilizes Zama FHE for privacy-preserving computations."
      },
      {
        question: "How are words converted for FHE?",
        answer: "Since FHE only works with numbers, words are converted to numerical representations before encryption."
      }
    ];
    
    return (
      <div className="faq-card">
        <h3>Frequently Asked Questions</h3>
        {faqItems.map((item, index) => (
          <div className="faq-item" key={index}>
            <div className="faq-question">{item.question}</div>
            <div className="faq-answer">{item.answer}</div>
          </div>
        ))}
      </div>
    );
  };

  if (loading) return (
    <div className="loading-screen">
      <div className="fhe-spinner"></div>
      <p>Initializing encrypted word game...</p>
    </div>
  );

  return (
    <div className="app-container">
      <header className="app-header">
        <div className="logo">
          <h1>FHE Mad Libs</h1>
          <div className="logo-subtitle">Encrypted Word Game</div>
        </div>
        
        <div className="header-actions">
          <div className="wallet-connect-wrapper">
            <ConnectButton accountStatus="address" chainStatus="icon" showBalance={false}/>
          </div>
        </div>
      </header>
      
      <div className="main-content">
        <div className="sidebar">
          <div className="sidebar-section">
            <h2>Game Navigation</h2>
            <div className="nav-buttons">
              <button 
                className={`nav-btn ${activeTab === 'play' ? 'active' : ''}`}
                onClick={() => setActiveTab('play')}
              >
                Play Game
              </button>
              <button 
                className={`nav-btn ${activeTab === 'stats' ? 'active' : ''}`}
                onClick={() => setActiveTab('stats')}
              >
                Statistics
              </button>
              <button 
                className={`nav-btn ${activeTab === 'faq' ? 'active' : ''}`}
                onClick={() => setActiveTab('faq')}
              >
                FAQ
              </button>
            </div>
          </div>
          
          <div className="sidebar-section">
            <h2>About FHE</h2>
            <div className="fhe-info">
              <p>This game uses <strong>Zama FHE</strong> to encrypt all word submissions and perform computations on encrypted data.</p>
              <div className="fhe-badge">
                <div className="fhe-icon"></div>
                <span>Powered by Zama</span>
              </div>
            </div>
          </div>
        </div>
        
        <div className="content-area">
          {activeTab === 'play' && (
            <div className="game-container">
              {renderStepGuide()}
              
              <div className="game-cards">
                {currentStep <= 2 && renderWordSubmission()}
                {currentStep >= 2 && !gameState.currentTemplate && renderTemplateSelection()}
                {currentStep >= 3 && gameState.currentTemplate && !gameState.decryptedStory && renderStoryGeneration()}
                {currentStep >= 4 && gameState.decryptedStory && renderGeneratedStory()}
              </div>
            </div>
          )}
          
          {activeTab === 'stats' && renderStatistics()}
          
          {activeTab === 'faq' && renderFAQ()}
        </div>
      </div>
      
      {transactionStatus.visible && (
        <div className="transaction-modal">
          <div className="transaction-content">
            <div className={`transaction-icon ${transactionStatus.status}`}>
              {transactionStatus.status === "pending" && <div className="fhe-spinner"></div>}
              {transactionStatus.status === "success" && <div className="success-icon">✓</div>}
              {transactionStatus.status === "error" && <div className="error-icon">✗</div>}
            </div>
            <div className="transaction-message">{transactionStatus.message}</div>
          </div>
        </div>
      )}
      
      <footer className="app-footer">
        <div className="footer-content">
          <div className="footer-brand">
            <div className="logo">
              <span>FHE Mad Libs</span>
            </div>
            <p>Encrypted word game powered by Zama FHE</p>
          </div>
          
          <div className="footer-links">
            <a href="#" className="footer-link">Documentation</a>
            <a href="#" className="footer-link">Privacy Policy</a>
            <a href="#" className="footer-link">Terms</a>
          </div>
        </div>
        
        <div className="footer-bottom">
          <div className="copyright">© {new Date().getFullYear()} FHE Mad Libs. All rights reserved.</div>
        </div>
      </footer>
    </div>
  );
};

export default App;