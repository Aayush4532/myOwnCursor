import { GoogleGenAI } from "@google/genai";
import readlineSync from 'readline-sync';
import { exec } from "child_process";
import { promisify } from "util";
import os from 'os';
import fs from 'fs/promises';
import path from 'path';

const platform = os.platform();

const asyncExecute = promisify(exec);

const History = [];
const ai = new GoogleGenAI({ apiKey: "" });

async function executeCommand({ command }) {
    try {
        const { stdout, stderr } = await asyncExecute(command);

        if (stderr) {
            return `Error: ${stderr}`;
        }

        return `Success: ${stdout || 'Command executed successfully'}`;
    } catch (error) {
        return `Error: ${error.message}`;
    }
}

async function writeFile({ filePath, content }) {
    try {
        const dir = path.dirname(filePath);
        await fs.mkdir(dir, { recursive: true });

        await fs.writeFile(filePath, content);
        return `Success: File created at ${filePath}`;
    } catch (error) {
        return `Error: ${error.message}`;
    }
}

const executeCommandDeclaration = {
    name: "executeCommand",
    description: "Execute a single terminal/shell command for operations like creating folders, listing files, or running programs",
    parameters: {
        type: 'OBJECT',
        properties: {
            command: {
                type: 'STRING',
                description: 'A single terminal command (e.g., "mkdir calculator", "ls -la", "npm install")'
            },
        },
        required: ['command']
    }
};

const writeFileDeclaration = {
    name: "writeFile",
    description: "Create or overwrite a file with the specified content. Use for HTML, CSS, JS files",
    parameters: {
        type: 'OBJECT',
        properties: {
            filePath: {
                type: 'STRING',
                description: 'Relative path to the file including extension (e.g., "my-app/index.html")'
            },
            content: {
                type: 'STRING',
                description: 'Full content to write to the file'
            }
        },
        required: ['filePath', 'content']
    }
};

const availableTools = {
    executeCommand,
    writeFile
};

async function runAgent(userProblem) {
    History.push({
        role: 'user',
        parts: [{ text: userProblem }]
    });

    while (true) {
        const response = await ai.models.generateContent({
            model: "gemini-2.5-flash",
            contents: History,
            config: {
                systemInstruction: `You are an expert AI agent specializing in automated frontend web development. Your goal is to build a complete, functional frontend for a website based on the user's request.

User's OS: ${platform}

<-- Workflow -->
1. PLAN: Determine next action
2. EXECUTE: Use appropriate tool
3. VALIDATE: Check results
4. REPEAT: Until task is complete

<-- Tool Selection Guide -->
- Use writeFile for creating HTML/CSS/JS files
- Use executeCommand for terminal operations (mkdir, ls, npm install, etc.)

<-- Project Structure -->
1. Create project folder
2. Create index.html, style.css, script.js
3. Write content to files
4. Validate content
5. Install dependencies if needed

<-- Final Step -->
When done, send a completion message with:
- Summary of created files
- Instructions to open index.html
- No further tool calls
`,
                tools: [{
                    functionDeclarations: [
                        executeCommandDeclaration,
                        writeFileDeclaration
                    ]
                }],
            },
        });

        if (response.functionCalls && response.functionCalls.length > 0) {
            const { name, args } = response.functionCalls[0];
            const funCall = availableTools[name];
            const result = await funCall(args);
            History.push({
                role: "model",
                parts: [{ functionCall: response.functionCalls[0] }],
            });

            History.push({
                role: "user",
                parts: [{ functionResponse: { name, response: { result } } }],
            });
        } else {
            History.push({
                role: 'model',
                parts: [{ text: response.text }]
            });
            console.log("\n" + response.text);
            break;
        }
    }
}
async function main() {
    console.log("WebDev Assistant: Let's build your website!");
    const userPrompt = readlineSync.question("Describe your website: ");
    await runAgent(userPrompt);
    main();
}
main();