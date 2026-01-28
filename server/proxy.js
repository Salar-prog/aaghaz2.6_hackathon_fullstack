/**
 * Tutor of Now - Thin Proxy Server
 * 
 * PURPOSE: Forward requests to OpenRouter API without exposing API key to frontend.
 * This server has NO state, NO business logic, NO validation per TRD specification.
 * 
 * DEPLOYMENT: Replace YOUR_OPENROUTER_API_KEY_HERE with your actual key before running.
 */

const express = require('express');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = 3000;

// ============================================================================
// CONFIGURATION - Replace with your API key before deployment
// ============================================================================
const OPENROUTER_API_KEY = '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';
const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';
const MODEL = 'openai/gpt-oss-120b:free'; // Using gpt-4o-mini as fallback for reliability

// ============================================================================
// MIDDLEWARE
// ============================================================================
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));

// ============================================================================
// PROXY ENDPOINT - Streaming support for explanations
// ============================================================================
app.post('/api/chat', async (req, res) => {
    const { messages, stream = false } = req.body;

    console.log('[PROXY] Request received:', {
        messageCount: messages?.length,
        stream,
        lastRole: messages?.[messages.length - 1]?.role
    });

    try {
        const response = await fetch(OPENROUTER_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${OPENROUTER_API_KEY}`,
                'HTTP-Referer': 'http://localhost:3000',
                'X-Title': 'Tutor of Now Demo'
            },
            body: JSON.stringify({
                model: MODEL,
                messages,
                stream,
                max_tokens: 4096
            })
        });

        if (!response.ok) {
            const error = await response.text();
            console.error('[PROXY] API error:', response.status, error);
            return res.status(response.status).json({
                error: 'LLM request failed',
                details: error
            });
        }

        // Handle streaming response
        if (stream) {
            res.setHeader('Content-Type', 'text/event-stream');
            res.setHeader('Cache-Control', 'no-cache');
            res.setHeader('Connection', 'keep-alive');

            const reader = response.body.getReader();
            const decoder = new TextDecoder();

            try {
                while (true) {
                    const { done, value } = await reader.read();
                    if (done) break;

                    const chunk = decoder.decode(value, { stream: true });
                    res.write(chunk);
                }
            } catch (streamError) {
                console.error('[PROXY] Stream error:', streamError.message);
            } finally {
                res.end();
            }
        } else {
            // Non-streaming response (quizzes, evaluations)
            const data = await response.json();
            console.log('[PROXY] Response received, tokens:', data.usage?.total_tokens);
            res.json(data);
        }

    } catch (error) {
        console.error('[PROXY] Request failed:', error.message);
        res.status(500).json({
            error: 'Proxy request failed',
            message: error.message
        });
    }
});

// ============================================================================
// SERVE FRONTEND
// ============================================================================
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});

// ============================================================================
// START SERVER
// ============================================================================
app.listen(PORT, () => {
    console.log(`
╔════════════════════════════════════════════════════════════════╗
║                      TUTOR OF NOW                              ║
║                AI-Powered Adaptive LMS Demo                    ║
╠════════════════════════════════════════════════════════════════╣
║  Server running at: http://localhost:${PORT}                     ║
║  Model: ${MODEL.padEnd(44)}║
╚════════════════════════════════════════════════════════════════╝
    `);

    if (OPENROUTER_API_KEY === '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') {
        console.warn('\n⚠️  WARNING: API key not set! Replace YOUR_OPENROUTER_API_KEY_HERE in proxy.js\n');
    }
});
