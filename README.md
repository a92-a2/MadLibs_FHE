# FHE-based Mad Libs Word Game

Unleash your creativity and wit with the **FHE-based Mad Libs Word Game**! This innovative project leverages **Zama's Fully Homomorphic Encryption (FHE) technology** to transform traditional word games into a thrilling, secure, and unpredictable experience. Players submit words (nouns, verbs, etc.) that are encrypted and used to fill in a story template, resulting in a hilarious narrative created right before your eyes—without anyone knowing the words used until the grand reveal! 

## The Problem: Lack of Privacy in Multiplayer Games 🎮

In the age where online interaction and gaming are at their peak, ensuring privacy and confidentiality becomes crucial. Many multiplayer games expose submitted words, which can lead to unfair advantages or simply spoil the fun. There's a pressing need for a way to participate in games without compromising individual input, ensuring a level playing field while boosting engagement and excitement.

## The FHE Solution: Securing Play with Innovation 🔒

By harnessing Zama's state-of-the-art Fully Homomorphic Encryption technology, our Mad Libs game guarantees that all player-submitted words remain encrypted until the story is generated and shared. This means:

- Player contributions are **confidential**—no one, including the game host, can see the words until all submissions are in.
- Words are **processed in the encrypted domain**, allowing for a fun and fair game that keeps everyone guessing until the final reveal.
- The project utilizes Zama's open-source libraries, such as **Concrete** and the **zama-fhe SDK**, ensuring robust security while facilitating smooth operation.

## Core Features 🌟

- **Encrypted Word Submission:** Each player's submission is securely encrypted using FHE technology.
- **Dynamic Story Generation:** The game generates stories in real-time using the submitted words while maintaining their confidentiality.
- **Simultaneous Story Reveal:** All players witness the outcome at the same time, enhancing the element of surprise and fun.
- **Engaging User Experience:** The game's whimsical, doodle-like theme promotes creativity and social interaction.

## Technology Stack 🛠️

The following technologies form the backbone of our project:

- **Zama's SDK:** Utilizing the Zama FHE libraries for secure computation.
- **Node.js:** For building and running the server-side application.
- **Hardhat:** For smart contract development and deployment.
- **Solidity:** The language used to write the smart contracts governing the game logic.

## Directory Structure 📂

Here’s a brief overview of the project structure:

```
MadLibs_FHE/
├── contracts/
│   └── MadLibs_FHE.sol
├── src/
│   ├── index.js
│   └── gameLogic.js
├── test/
│   └── game.test.js
├── package.json
└── README.md
```

## Installation Guide 🛠️

To get started with the FHE-based Mad Libs Word Game, please follow these steps:

1. Ensure you have **Node.js** and **Hardhat** installed on your machine.
2. Download the project files manually (no `git clone` allowed).
3. Navigate to the project directory in your terminal.
4. Run the following command to install dependencies:

   ```bash
   npm install
   ```

   This will fetch all the required libraries, including Zama's FHE libraries.

## Build & Run Guide 🚀

After installation, you can compile, test, and run the project with the following commands:

1. **Compile the smart contracts:**

   ```bash
   npx hardhat compile
   ```

2. **Run tests to ensure everything works seamlessly:**

   ```bash
   npx hardhat test
   ```

3. **Start the application:**

   ```bash
   node src/index.js
   ```

   Your game should now be running! You can start playing with friends and experience the joy of collaborative creativity.

## Example Code Snippet 📝

Here's a simple code snippet that showcases how player submissions are processed securely:

```javascript
const { FHE, encrypt, decrypt } = require('zama-fhe-sdk');

// Example function to gather words from players
async function gatherWords(playerWords) {
    const encryptedWords = await Promise.all(playerWords.map(word => encrypt(word))); // Encrypt each word
    const story = generateStory(encryptedWords); // Generate story using encrypted words
    console.log('Story generated! Waiting for the reveal...');
    // Decrypt and display the story when ready
    const decryptedStory = await decrypt(story);
    console.log('Final Story:', decryptedStory);
}
```

## Acknowledgements 🙌

This project is made possible thanks to **Zama** and its outstanding team for pioneering work in Fully Homomorphic Encryption technology. Their open-source tools empower developers to build confidential applications on the blockchain landscape, enhancing security without sacrificing functionality.

Join us in reimagining gameplay where privacy and fun coexist! Start contributing to the FHE-based Mad Libs Word Game today, and let the laughs—and surprises—begin!