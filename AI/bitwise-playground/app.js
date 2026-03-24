// Bitwise Playground - Python Specific Agent with Gemini API

/**
 * Represents each state in the search space.
 */
class Node {
    constructor(state, parent = null) {
        this.state = state;
        this.heuristic = 0;
        this.parent = parent;
        this.children = [];
    }

    addChild(childNode) {
        this.children.push(childNode);
    }
}

/**
 * Custom priority queue to handle the BFS frontier.
 */
class PriorityQueue {
    constructor() {
        this.items = [];
    }

    enqueue(node) {
        let added = false;
        for (let i = 0; i < this.items.length; i++) {
            if (node.heuristic < this.items[i].heuristic) {
                this.items.splice(i, 0, node);
                added = true;
                break;
            }
        }
        if (!added) {
            this.items.push(node);
        }
    }

    dequeue() {
        return this.items.shift();
    }

    isEmpty() {
        return this.items.length === 0;
    }
}

// --- API & Core Engine ---

const apiKeyInput = document.getElementById('gemini-api-key');
const saveKeyBtn = document.getElementById('save-key-btn');
const treeContainer = document.getElementById('tree-container');

// Load saved key
const savedKey = sessionStorage.getItem('geminiApiKey');
if (savedKey && apiKeyInput) {
    apiKeyInput.value = savedKey;
}

if (saveKeyBtn) {
    saveKeyBtn.addEventListener('click', () => {
        const key = apiKeyInput.value.trim();
        if (key) {
            sessionStorage.setItem('geminiApiKey', key);
            apiKeyInput.type = "password";
            treeContainer.innerHTML = '';
            const statusEl = document.createElement('div');
            statusEl.className = 'tree-status';
            statusEl.innerText = 'API Key saved.';
            treeContainer.appendChild(statusEl);
        }
    });
}

/**
 * Fetches JSON payload from Gemini API
 */
async function fetchGeminiCandidates(context) {
    const apiKey = sessionStorage.getItem('geminiApiKey') || (apiKeyInput ? apiKeyInput.value.trim() : "");
    if (!apiKey) {
        throw new Error("Please enter Gemini API Key.");
    }
    
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`;
    
    const payload = {
        contents: [{
            parts: [{
                text: "You are the backend for a Best First Search code autocomplete UI. The user is writing Python. Read the provided code context. Generate exactly 3 distinct, highly probable code completions that immediately follow the cursor. Do not explain the code. Return ONLY a valid JSON array of objects. Each object must have a 'state' key (the code string) and a 'heuristic' key (an integer from 0 to 100, where a lower number means you are highly confident it is the best completion). Do not include the preceding code context in the 'state' string, only the exact continuation characters.\n\nCode Context:\n" + context
            }]
        }]
    };

    const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    });

    if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.error?.message || "Gemini API request failed.");
    }

    const data = await response.json();
    const candidateText = data.candidates?.[0]?.content?.parts?.[0]?.text || "[]";
    
    // Clean JSON formatting
    const cleanedText = candidateText.replace(/```json/g, '').replace(/```/g, '').trim();
    
    try {
        return JSON.parse(cleanedText);
    } catch (e) {
        console.error("Failed to parse Gemini response:", cleanedText);
        throw new Error("Gemini returned invalid JSON format.");
    }
}

/**
 * Executes async BFS
 */
async function runBFS(currentContext, mode) {
    console.log(`--- Starting Async BFS (${mode} mode) ---`);
    console.log(`Context: "${currentContext}"`);
    
    treeContainer.innerHTML = '';
    const loadingEl = document.createElement('div');
    loadingEl.className = 'tree-status';
    loadingEl.innerText = 'Gemini is evaluating candidates...';
    treeContainer.appendChild(loadingEl);
    
    const frontier = new PriorityQueue();
    const rootStateLabel = currentContext.length > 20 
        ? currentContext.substring(currentContext.length - 20) + "..." 
        : (currentContext || "Empty Context");
    const root = new Node(rootStateLabel);
    
    try {
        const candidates = await fetchGeminiCandidates(currentContext);
        console.log(`Generated ${candidates.length} candidates from Gemini.`);
        
        if (!Array.isArray(candidates) || candidates.length === 0) {
            throw new Error("No candidates received from Gemini.");
        }
        
        for (const candidate of candidates) {
            if (!candidate.state && candidate.state !== "") continue;
            
            const childNode = new Node(candidate.state, root);
            childNode.heuristic = typeof candidate.heuristic === 'number' ? candidate.heuristic : 50;
            
            root.addChild(childNode);
            frontier.enqueue(childNode);
            
            console.log(`  -> Candidate: "${candidate.state.replace(/\n/g, '\\n')}" | h(n) = ${childNode.heuristic}`);
        }
    } catch (err) {
        console.error("BFS Engine Error:", err);
        loadingEl.innerText = `Error: ${err.message}`;
        return null;
    }
    
    const bestNode = frontier.dequeue();
    
    if (bestNode) {
        console.log(`⭐ Optimal node selected: "${bestNode.state.replace(/\n/g, '\\n')}" with h(n) = ${bestNode.heuristic}`);
    } else {
        console.log("No valid candidates generated.");
        loadingEl.innerText = `Error: No valid completions found.`;
        return null; 
    }
    console.log("-----------------------------------");
    
    return {
        rootNode: root,
        optimalNode: bestNode
    };
}

// --- Visual Rendering ---

function escapeHTML(str) {
    if (!str) return "";
    return str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

function renderTree(treeData) {
    const { rootNode, optimalNode } = treeData;
    if (!treeContainer) return;
    
    treeContainer.innerHTML = '';
    
    const statusEl = document.createElement('div');
    statusEl.className = 'tree-status';
    statusEl.innerText = 'Expanding frontier...';
    treeContainer.appendChild(statusEl);
    
    const rootEl = document.createElement('div');
    rootEl.className = 'node root-node';
    
    const rootText = document.createElement('div');
    rootText.className = 'node-text';
    rootText.innerHTML = escapeHTML(rootNode.state);
    rootEl.appendChild(rootText);
    
    treeContainer.appendChild(rootEl);
    
    statusEl.innerText = 'Evaluating heuristics... expanding frontier...';
    
    setTimeout(() => {
        const rowEl = document.createElement('div');
        rowEl.className = 'node-row';
        
        const childElements = [];
        
        for (const child of rootNode.children) {
            const childEl = document.createElement('div');
            childEl.className = 'node';
            
            const childText = document.createElement('div');
            childText.className = 'node-text';
            childText.innerHTML = escapeHTML(child.state);
            
            const childScore = document.createElement('div');
            childScore.className = 'node-score';
            childScore.innerText = `h(n) = ${child.heuristic}`;
            
            childEl.appendChild(childText);
            childEl.appendChild(childScore);
            
            rowEl.appendChild(childEl);
            
            childElements.push({
                nodeData: child,
                element: childEl
            });
        }
        
        treeContainer.appendChild(rowEl);
        statusEl.innerText = 'Comparing candidate scores...';
        
        setTimeout(() => {
            statusEl.innerText = 'Optimal path selected!';
            const optimalMatch = childElements.find(item => item.nodeData === optimalNode);
            if (optimalMatch) {
                optimalMatch.element.classList.add('best');
            }
        }, 600);
        
    }, 300);
}

// --- UX & Event Binding (Ghost Text overlay) ---

let currentMode = 'autocomplete';
const editor = document.getElementById('code-editor');
const modeSelect = document.getElementById('mode-select');
const triggerBtn = document.getElementById('trigger-agent-btn');
const overlay = document.getElementById('ghost-text-overlay');

let isSuggestionActive = false;
let currentSuggestion = "";

if (modeSelect) {
    modeSelect.addEventListener('change', (e) => {
        currentMode = e.target.value;
        editor.focus();
    });
}

function debounce(func, delay) {
    let debounceTimer;
    return function(...args) {
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => func.apply(this, args), delay);
    };
}

editor.addEventListener('scroll', () => {
    overlay.scrollTop = editor.scrollTop;
    overlay.scrollLeft = editor.scrollLeft;
});

function updateOverlay(ghostText = "") {
    requestAnimationFrame(() => {
        const escapedUserText = escapeHTML(editor.value);
        if (ghostText) {
            overlay.innerHTML = escapedUserText + `<span class="ghost-text">${escapeHTML(ghostText)}</span>`;
        } else {
            overlay.innerHTML = escapedUserText;
        }
    });
}

editor.addEventListener('input', () => {
    if (isSuggestionActive) {
        clearSuggestion();
    } else {
        updateOverlay();
    }
});

function clearSuggestion() {
    isSuggestionActive = false;
    currentSuggestion = "";
    updateOverlay();
    treeContainer.innerHTML = '';
    const statusEl = document.createElement('div');
    statusEl.className = 'tree-status';
    statusEl.innerText = 'Waiting for input...';
    treeContainer.appendChild(statusEl);
}

async function executeSearch(mode) {
    if (isSuggestionActive) {
        clearSuggestion();
    }
    
    const text = editor.value;
    if (!text) return; // don't search if empty
    
    // We await the result from Gemini
    const result = await runBFS(text, mode);
    if (!result) return;
    
    renderTree(result);
    
    setTimeout(() => {
        if (result.optimalNode) {
            isSuggestionActive = true;
            currentSuggestion = result.optimalNode.state;
            
            updateOverlay(currentSuggestion);
            const statusEl = treeContainer.querySelector('.tree-status');
            if (statusEl) statusEl.innerText = 'Optimal path selected! Press Tab to accept.';
        }
    }, 900);
}

// Ensure 150ms strict debounce
const handleTyping = debounce((key) => {
    if (currentMode === 'autocomplete' && key === ' ') {
        executeSearch('autocomplete');
    }
}, 150);

editor.addEventListener('keyup', (e) => {
    if (!isSuggestionActive && e.key === ' ') {
        handleTyping(e.key);
    }
});

editor.addEventListener('keydown', (e) => {
    if (e.key === 'Tab' && isSuggestionActive) {
        e.preventDefault();
        
        const lines = editor.value.split('\n');
        const lastLine = lines[lines.length - 1];
        const indentMatch = lastLine.match(/^\s*/);
        const indent = indentMatch ? indentMatch[0] : "";
        
        let appendText = currentSuggestion;
        if (currentMode === 'generation' && appendText.includes('\n')) {
            // align subsequent lines to current indent width if generating a block
            const replacement = '\n' + indent;
            appendText = appendText.replace(/\n/g, replacement);
            if (!appendText.startsWith('\n')) {
                appendText = '\n' + indent + appendText;
            }
        }
        
        editor.value += appendText;
        clearSuggestion();
        return;
    }
    
    if (isSuggestionActive && e.key !== 'Control' && e.key !== 'Shift' && e.key !== 'Alt' && e.key !== 'Meta') {
        clearSuggestion();
    }
    
    if (e.ctrlKey && e.key === 'Enter') {
        e.preventDefault();
        executeSearch('generation');
    }
});

if (triggerBtn) {
    triggerBtn.addEventListener('click', () => {
        executeSearch('generation');
        editor.focus();
    });
}

// Init
clearSuggestion();
console.log("Bitwise Playground fully integrated with Gemini API.");
