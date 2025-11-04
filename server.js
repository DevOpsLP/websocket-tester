require('dotenv').config();
const express = require('express');
const WebSocket = require('ws');
const http = require('http');
const swaggerJsdoc = require('swagger-jsdoc');

const PORT = process.env.PORT || 3003;
const BASE_URL = process.env.BASE_URL || `http://localhost:${PORT}`;

const app = express();
app.use(express.json());

const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

// Sets for registered and active devices
const registeredDevices = new Set();
const activeConnections = new Map(); // deviceId → ws

// ---------- SWAGGER/OPENAPI CONFIGURATION ----------

const swaggerOptions = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'WebSocket Gateway API',
      version: '1.0.0',
      description: `API for managing WebSocket device connections and sending commands.

📖 **Check out the [Complete Flow Documentation](${BASE_URL}/documentation) for a step-by-step guide**

## WebSocket Communication

After registering a device via HTTP POST /gateway/register, the device connects via WebSocket and sends an authentication message:
\`\`\`json
{
  "type": "register",
  "device": "gate1",
  "action": "auth"
}
\`\`\`

Upon successful authentication, the server responds with:
\`\`\`json
{
  "type": "success",
  "code": 200,
  "msg": "Device gate1 authenticated"
}
\`\`\`

Once authenticated, devices may receive command messages from the server. See the WebSocketCommandMessage schema for all possible commands and examples.`,
    },
    servers: [
      {
        url: BASE_URL,
        description: 'Gateway Server',
      },
    ],
    components: {
      schemas: {
        RegisterRequest: {
          type: 'object',
          required: ['device'],
          properties: {
            device: {
              type: 'string',
              description: 'Device identifier',
              example: 'gate1',
            },
          },
        },
        RegisterResponse: {
          type: 'object',
          properties: {
            ok: {
              type: 'boolean',
              example: true,
            },
            msg: {
              type: 'string',
              example: 'Device gate1 registered and awaiting WS auth',
            },
          },
        },
        CommandResponse: {
          type: 'object',
          properties: {
            success: {
              type: 'boolean',
              example: true,
            },
          },
        },
        ErrorResponse: {
          type: 'object',
          properties: {
            type: {
              type: 'string',
              example: 'error',
            },
            code: {
              type: 'number',
              example: 400,
            },
            msg: {
              type: 'string',
              example: 'Invalid or missing type field',
            },
          },
        },
        WebSocketRegisterMessage: {
          type: 'object',
          required: ['type', 'device', 'action'],
          properties: {
            type: {
              type: 'string',
              enum: ['register'],
              example: 'register',
            },
            device: {
              type: 'string',
              example: 'gate1',
            },
            action: {
              type: 'string',
              enum: ['auth'],
              example: 'auth',
            },
          },
        },
        WebSocketCommandMessage: {
          type: 'object',
          required: ['type', 'device', 'action'],
          description: 'Command message sent from server to device via WebSocket after successful authentication',
          properties: {
            type: {
              type: 'string',
              enum: ['command'],
              example: 'command',
            },
            device: {
              type: 'string',
              example: 'gate1',
            },
            action: {
              type: 'string',
              enum: ['let-me-in', 'report-all', 'admin-move-up', 'admin-move-down'],
              description: 'Command action to execute',
              example: 'let-me-in',
            },
          },
          examples: {
            letMeInGate1: {
              summary: 'Let me in command for gate1',
              value: {
                type: 'command',
                device: 'gate1',
                action: 'let-me-in',
              },
            },
            letMeInGate2: {
              summary: 'Let me in command for gate2',
              value: {
                type: 'command',
                device: 'gate2',
                action: 'let-me-in',
              },
            },
            reportAll: {
              summary: 'Report all command',
              value: {
                type: 'command',
                device: 'gate1',
                action: 'report-all',
              },
            },
            adminMoveUp: {
              summary: 'Admin move up command',
              value: {
                type: 'command',
                device: 'gate1',
                action: 'admin-move-up',
              },
            },
            adminMoveDown: {
              summary: 'Admin move down command',
              value: {
                type: 'command',
                device: 'gate1',
                action: 'admin-move-down',
              },
            },
          },
        },
        WebSocketSuccessResponse: {
          type: 'object',
          properties: {
            type: {
              type: 'string',
              example: 'success',
            },
            code: {
              type: 'number',
              example: 200,
            },
            msg: {
              type: 'string',
              example: 'Device gate1 authenticated',
            },
          },
        },
      },
    },
  },
  apis: ['./server.js'],
};

const swaggerSpec = swaggerJsdoc(swaggerOptions);

// Serve OpenAPI JSON
app.get('/api-docs.json', (req, res) => {
  res.setHeader('Content-Type', 'application/json');
  res.send(swaggerSpec);
});

// Serve ReDoc UI
app.get('/docs', (req, res) => {
  res.send(`
<!doctype html>
<html>
  <head>
    <meta charset="utf-8">
    <title>WebSocket Gateway API Documentation</title>
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <style>
      body {
        margin: 0;
        padding: 0;
      }
    </style>
  </head>
  <body>
    <redoc spec-url="/api-docs.json"></redoc>
    <script src="https://cdn.redoc.ly/redoc/latest/bundles/redoc.standalone.js"></script>
  </body>
</html>
  `);
});

// Serve Flow Documentation Page
app.get('/documentation', (req, res) => {
  res.send(`
<!doctype html>
<html>
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>WebSocket Gateway - Flow Documentation</title>
    <style>
      * {
        margin: 0;
        padding: 0;
        box-sizing: border-box;
      }
      body {
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, sans-serif;
        background: linear-gradient(135deg, #1e1e1e 0%, #2d2d2d 100%);
        color: #ffffff;
        line-height: 1.6;
        padding: 20px;
      }
      .container {
        max-width: 1200px;
        margin: 0 auto;
        background: #252525;
        border-radius: 12px;
        padding: 40px;
        box-shadow: 0 10px 40px rgba(0, 0, 0, 0.3);
      }
      h1 {
        color: #4CAF50;
        margin-bottom: 10px;
        font-size: 2.5em;
        border-bottom: 3px solid #4CAF50;
        padding-bottom: 15px;
      }
      h2 {
        color: #4CAF50;
        margin-top: 40px;
        margin-bottom: 20px;
        font-size: 1.8em;
        padding-left: 15px;
        border-left: 4px solid #4CAF50;
      }
      h3 {
        color: #81C784;
        margin-top: 30px;
        margin-bottom: 15px;
        font-size: 1.3em;
      }
      .step {
        background: #2d2d2d;
        border-left: 4px solid #4CAF50;
        padding: 20px;
        margin: 20px 0;
        border-radius: 6px;
        box-shadow: 0 2px 10px rgba(0, 0, 0, 0.2);
      }
      .step-number {
        display: inline-block;
        background: #4CAF50;
        color: #1e1e1e;
        width: 35px;
        height: 35px;
        border-radius: 50%;
        text-align: center;
        line-height: 35px;
        font-weight: bold;
        margin-right: 15px;
        font-size: 1.1em;
      }
      .code-block {
        background: #1e1e1e;
        border: 1px solid #404040;
        border-radius: 6px;
        padding: 15px;
        margin: 15px 0;
        overflow-x: auto;
        font-family: 'Courier New', monospace;
        font-size: 0.9em;
      }
      .code-block code {
        color: #a8d8a8;
      }
      .method {
        display: inline-block;
        padding: 4px 8px;
        border-radius: 4px;
        font-weight: bold;
        font-size: 0.85em;
        margin-right: 10px;
      }
      .method.post {
        background: #4CAF50;
        color: #1e1e1e;
      }
      .method.get {
        background: #2196F3;
        color: #ffffff;
      }
      .endpoint {
        color: #81C784;
        font-family: 'Courier New', monospace;
      }
      .response {
        background: #1e3a1e;
        border-left: 3px solid #4CAF50;
        padding: 12px;
        margin: 10px 0;
        border-radius: 4px;
      }
      .error {
        background: #3a1e1e;
        border-left: 3px solid #f44336;
        padding: 12px;
        margin: 10px 0;
        border-radius: 4px;
      }
      .info-box {
        background: #1e2a3a;
        border-left: 4px solid #2196F3;
        padding: 15px;
        margin: 20px 0;
        border-radius: 6px;
      }
      .success-box {
        background: #1e3a1e;
        border-left: 4px solid #4CAF50;
        padding: 15px;
        margin: 20px 0;
        border-radius: 6px;
      }
      .warning-box {
        background: #3a3a1e;
        border-left: 4px solid #FFC107;
        padding: 15px;
        margin: 20px 0;
        border-radius: 6px;
      }
      ul, ol {
        margin-left: 30px;
        margin-top: 10px;
      }
      li {
        margin: 8px 0;
      }
      .nav-links {
        margin-top: 30px;
        padding-top: 20px;
        border-top: 1px solid #404040;
      }
      .nav-links a {
        color: #4CAF50;
        text-decoration: none;
        margin-right: 20px;
        padding: 8px 15px;
        background: #2d2d2d;
        border-radius: 4px;
        display: inline-block;
        transition: background 0.3s;
      }
      .nav-links a:hover {
        background: #404040;
      }
      .flow-diagram {
        background: #1e1e1e;
        padding: 20px;
        border-radius: 6px;
        margin: 20px 0;
        text-align: center;
      }
      .flow-arrow {
        color: #4CAF50;
        font-size: 1.5em;
        margin: 10px 0;
      }
      .flow-step {
        background: #2d2d2d;
        padding: 15px;
        margin: 10px 0;
        border-radius: 6px;
        border: 2px solid #4CAF50;
      }
    </style>
  </head>
  <body>
    <div class="container">
      <h1>🔌 WebSocket Gateway - Complete Flow Documentation</h1>
      
      <div class="info-box">
        <strong>📖 Overview:</strong> This guide explains the complete authentication and connection flow for devices connecting to the WebSocket Gateway. Follow these steps in order to establish a successful connection.
      </div>

      <h2>📋 Prerequisites</h2>
      <ul>
        <li>Server running on <code>${BASE_URL}</code></li>
        <li>Device identifier ready (e.g., "gate1", "gate2")</li>
        <li>HTTP client for registration (curl, Postman, etc.)</li>
        <li>WebSocket client library (ws for Node.js, or any WebSocket library)</li>
      </ul>

      <h2>🔄 Complete Flow Overview</h2>
      <div class="flow-diagram">
        <div class="flow-step">1. HTTP Registration</div>
        <div class="flow-arrow">↓</div>
        <div class="flow-step">2. WebSocket Connection</div>
        <div class="flow-arrow">↓</div>
        <div class="flow-step">3. WebSocket Authentication</div>
        <div class="flow-arrow">↓</div>
        <div class="flow-step">4. Receive Commands</div>
      </div>

      <h2>📝 Step-by-Step Guide</h2>

      <div class="step">
        <h3><span class="step-number">1</span> HTTP Registration (Pre-register Device)</h3>
        <p>First, register your device via HTTP POST request. This must be done <strong>before</strong> connecting via WebSocket.</p>
        
        <div class="code-block">
          <span class="method post">POST</span><span class="endpoint">/gateway/register</span>
        </div>

        <p><strong>Request Body:</strong></p>
        <div class="code-block">
<code>{
  "device": "gate1"
}</code>
        </div>

        <p><strong>Example using cURL:</strong></p>
        <div class="code-block">
<code>curl -X POST ${BASE_URL}/gateway/register \\
  -H "Content-Type: application/json" \\
  -d '{"device": "gate1"}'</code>
        </div>

        <p><strong>Success Response (200):</strong></p>
        <div class="response">
          <code>{
  "ok": true,
  "msg": "Device gate1 registered and awaiting WS auth"
}</code>
        </div>

        <p><strong>Error Response (400):</strong></p>
        <div class="error">
          <code>{
  "type": "error",
  "code": 400,
  "msg": "Missing device ID"
}</code>
        </div>

        <div class="success-box">
          <strong>✅ Important:</strong> After successful registration, the device is now pre-registered and can proceed to WebSocket authentication. The device ID will be validated when connecting via WebSocket.
        </div>
      </div>

      <div class="step">
        <h3><span class="step-number">2</span> Establish WebSocket Connection</h3>
        <p>Connect to the WebSocket server using the WebSocket URL. No authentication is required at this point - authentication happens via messages.</p>

        <p><strong>WebSocket URL:</strong></p>
        <div class="code-block">
        <code>
${BASE_URL.replace('http://', 'ws://').replace('https://', 'wss://')}</code>
        </div>


        <div class="info-box">
          <strong>ℹ️ Note:</strong> The WebSocket connection is established, but the device is not yet authenticated. You must send an authentication message immediately after connection.
        </div>
      </div>

      <div class="step">
        <h3><span class="step-number">3</span> WebSocket Authentication (Register via WebSocket)</h3>
        <p>Once connected, send an authentication message to register the device. The device ID must match the one registered in Step 1.</p>

        <p><strong>Authentication Message Format:</strong></p>
        <div class="code-block">
<code>{
  "type": "register",
  "device": "gate1",
  "action": "auth"
}</code>
        </div>

        <p><strong>Complete Example (Node.js):</strong></p>
        <div class="code-block">
<code>const WebSocket = require('ws');
const ws = new WebSocket('ws://localhost:3003');

ws.on('open', () => {
  // Send authentication message
  ws.send(JSON.stringify({
    type: 'register',
    device: 'gate1',
    action: 'auth'
  }));
});

ws.on('message', (data) => {
  const message = JSON.parse(data.toString());
  
  if (message.type === 'success') {
    console.log('✅ Authentication successful:', message.msg);
    // Device is now authenticated and ready to receive commands
  } else if (message.type === 'error') {
    console.error('❌ Authentication failed:', message.msg);
    ws.close();
  }
});</code>
        </div>

        <p><strong>Success Response:</strong></p>
        <div class="response">
          <code>{
  "type": "success",
  "code": 200,
  "msg": "Device gate1 authenticated"
}</code>
        </div>

        <p><strong>Error Responses:</strong></p>
        
        <p><em>Device not registered (403):</em></p>
        <div class="error">
          <code>{
  "type": "error",
  "code": 403,
  "msg": "Device not registered via HTTP"
}</code>
        </div>

        <p><em>Invalid message format (400):</em></p>
        <div class="error">
          <code>{
  "type": "error",
  "code": 400,
  "msg": "Invalid or missing type field"
}</code>
        </div>

        <p><em>Other validation errors:</em></p>
        <ul>
          <li><code>{"type": "error", "code": 400, "msg": "Invalid or missing action field"}</code></li>
          <li><code>{"type": "error", "code": 400, "msg": "Invalid or missing device field"}</code></li>
          <li><code>{"type": "error", "code": 400, "msg": "Invalid JSON format"}</code></li>
        </ul>

        <div class="warning-box">
          <strong>⚠️ Important:</strong> If authentication fails, the WebSocket connection will be closed. You must register the device via HTTP first (Step 1) before attempting WebSocket authentication.
        </div>
      </div>

      <div class="step">
        <h3><span class="step-number">4</span> Receive Commands from Server</h3>
        <p>Once authenticated, your device can receive command messages from the server. These commands are triggered when HTTP endpoints are called.</p>

        <p><strong>Command Message Format:</strong></p>
        <div class="code-block">
<code>{
  "type": "command",
  "device": "gate1",
  "action": "let-me-in"
}</code>
        </div>
        <p><strong>Available Commands:</strong></p>
        <ul>
          <li><code>let-me-in</code> - Open gate/access</li>
          <li><code>report-all</code> - Request status report</li>
          <li><code>admin-move-up</code> - Admin command: Move up</li>
          <li><code>admin-move-down</code> - Admin command: Move down</li>
        </ul>

        <p><strong>Example Command Messages You Will Receive:</strong></p>
        <div class="code-block">
<code>// let-me-in command
{
  "type": "command",
  "device": "gate1",
  "action": "let-me-in"
}
</br>
// report-all command
{
  "type": "command",
  "device": "gate1",
  "action": "report-all"
}
</br>

// admin-move-up command
{
  "type": "command",
  "device": "gate1",
  "action": "admin-move-up"
}
</br>

// admin-move-down command
{
  "type": "command",
  "device": "gate1",
  "action": "admin-move-down"
}</code>
        </div>

        <div class="info-box">
          <strong>ℹ️ Note:</strong> Commands are sent automatically by the server when HTTP endpoints like <code>POST /gateway/:device/let-me-in</code> are triggered. Your device should always listen for messages and handle commands accordingly.
        </div>
      </div>

      <h2>📚 Additional Resources</h2>
      <ul>
        <li><strong>API Documentation:</strong> Visit <a href="/docs" style="color: #4CAF50;">/docs</a> for interactive API documentation</li>
        <li><strong>WebSocket Messages:</strong> Visit <a href="/websocket/messages" style="color: #4CAF50;">/websocket/messages</a> for all possible command messages</li>
        <li><strong>OpenAPI Spec:</strong> Visit <a href="/api-docs.json" style="color: #4CAF50;">/api-docs.json</a> for the complete OpenAPI specification</li>
      </ul>

      <div class="nav-links">
        <a href="/docs">📖 API Documentation</a>
        <a href="/websocket/messages">💬 WebSocket Messages</a>
      </div>
    </div>
  </body>
</html>
  `);
});

// ---------- EXPRESS ENDPOINTS ----------


/**
 * @swagger
 * /websocket/messages:
 *   get:
 *     summary: Get WebSocket message documentation
 *     tags: [WebSocket]
 *     description: Returns all possible WebSocket command messages that devices receive after authentication
 *     responses:
 *       200:
 *         description: WebSocket message examples
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 description:
 *                   type: string
 *                 commands:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/WebSocketCommandMessage'
 *             examples:
 *               allCommands:
 *                 summary: All possible WebSocket command messages
 *                 value:
 *                   description: "Command messages sent from server to device via WebSocket after successful authentication"
 *                   commands: [
 *                     {
 *                       type: "command",
 *                       device: "gate1",
 *                       action: "let-me-in"
 *                     },
 *                     {
 *                       type: "command",
 *                       device: "gate2",
 *                       action: "let-me-in"
 *                     },
 *                     {
 *                       type: "command",
 *                       device: "gate1",
 *                       action: "report-all"
 *                     },
 *                     {
 *                       type: "command",
 *                       device: "gate1",
 *                       action: "admin-move-up"
 *                     },
 *                     {
 *                       type: "command",
 *                       device: "gate1",
 *                       action: "admin-move-down"
 *                     }
 *                   ]
 */
app.get('/websocket/messages', (req, res) => {
  res.json({
    description: 'Command messages sent from server to device via WebSocket after successful authentication',
    commands: [
      {
        type: 'command',
        device: 'gate1',
        action: 'let-me-in',
      },
      {
        type: 'command',
        device: 'gate2',
        action: 'let-me-in',
      },
      {
        type: 'command',
        device: 'gate1',
        action: 'report-all',
      },
      {
        type: 'command',
        device: 'gate1',
        action: 'admin-move-up',
      },
      {
        type: 'command',
        device: 'gate1',
        action: 'admin-move-down',
      },
    ],
    note: 'These messages are sent automatically by the server when HTTP endpoints are triggered. Devices should listen for messages with type="command" and handle the action accordingly.',
  });
});

/**
 * @swagger
 * /gateway/register:
 *   post:
 *     summary: Register a device for WebSocket authentication
 *     tags: [Gateway]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/RegisterRequest'
 *           examples:
 *             gate1:
 *               summary: Register gate1 device
 *               value:
 *                 device: gate1
 *             gate2:
 *               summary: Register gate2 device
 *               value:
 *                 device: gate2
 *     responses:
 *       200:
 *         description: Device registered successfully
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/RegisterResponse'
 *             examples:
 *               success:
 *                 summary: Successful registration
 *                 value:
 *                   ok: true
 *                   msg: Device gate1 registered and awaiting WS auth
 *       400:
 *         description: Missing device ID
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *             examples:
 *               missing-device:
 *                 summary: Missing device field
 *                 value:
 *                   type: error
 *                   code: 400
 *                   msg: Missing device ID
 */
app.post('/gateway/register', (req, res) => {
  const { device } = req.body;
  if (!device) {
    return res.status(400).json({ 
      type: 'error', 
      code: 400, 
      msg: 'Missing device ID' 
    });
  }
  registeredDevices.add(device);
  console.log(`Device ${device} pre-registered via HTTP`);
  res.json({ 
    ok: true, 
    msg: `Device ${device} registered and awaiting WS auth` 
  });
});

// Send formatted command message
function sendCommand(device, action) {
  const ws = activeConnections.get(device);
  if (!ws || ws.readyState !== WebSocket.OPEN) return false;
  const payload = { type: 'command', device, action };
  ws.send(JSON.stringify(payload));
  console.log(`Sent command to ${device}:`, payload);
  return true;
}

/**
 * @swagger
 * /gateway/{device}/let-me-in:
 *   post:
 *     summary: Send "let-me-in" command to a device
 *     tags: [Commands]
 *     parameters:
 *       - in: path
 *         name: device
 *         required: true
 *         schema:
 *           type: string
 *         description: Device identifier
 *         example: gate1
 *     responses:
 *       200:
 *         description: Command sent successfully
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/CommandResponse'
 *             examples:
 *               success:
 *                 summary: Command sent successfully
 *                 value:
 *                   success: true
 *               device-offline:
 *                 summary: Device not connected
 *                 value:
 *                   success: false
 */
app.post('/gateway/:device/let-me-in', (req, res) => {
  res.json({ success: sendCommand(req.params.device, 'let-me-in') });
});

/**
 * @swagger
 * /gateway/{device}/report-all:
 *   post:
 *     summary: Send "report-all" command to a device
 *     tags: [Commands]
 *     parameters:
 *       - in: path
 *         name: device
 *         required: true
 *         schema:
 *           type: string
 *         description: Device identifier
 *         example: gate1
 *     responses:
 *       200:
 *         description: Command sent successfully
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/CommandResponse'
 *             examples:
 *               success:
 *                 summary: Command sent successfully
 *                 value:
 *                   success: true
 *               device-offline:
 *                 summary: Device not connected
 *                 value:
 *                   success: false
 */
app.post('/gateway/:device/report-all', (req, res) => {
  res.json({ success: sendCommand(req.params.device, 'report-all') });
});

/**
 * @swagger
 * /gateway/{device}/admin-move-up:
 *   post:
 *     summary: Send "admin-move-up" command to a device
 *     tags: [Commands]
 *     parameters:
 *       - in: path
 *         name: device
 *         required: true
 *         schema:
 *           type: string
 *         description: Device identifier
 *         example: gate1
 *     responses:
 *       200:
 *         description: Command sent successfully
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/CommandResponse'
 *             examples:
 *               success:
 *                 summary: Command sent successfully
 *                 value:
 *                   success: true
 *               device-offline:
 *                 summary: Device not connected
 *                 value:
 *                   success: false
 */
app.post('/gateway/:device/admin-move-up', (req, res) => {
  res.json({ success: sendCommand(req.params.device, 'admin-move-up') });
});

/**
 * @swagger
 * /gateway/{device}/admin-move-down:
 *   post:
 *     summary: Send "admin-move-down" command to a device
 *     tags: [Commands]
 *     parameters:
 *       - in: path
 *         name: device
 *         required: true
 *         schema:
 *           type: string
 *         description: Device identifier
 *         example: gate1
 *     responses:
 *       200:
 *         description: Command sent successfully
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/CommandResponse'
 *             examples:
 *               success:
 *                 summary: Command sent successfully
 *                 value:
 *                   success: true
 *               device-offline:
 *                 summary: Device not connected
 *                 value:
 *                   success: false
 */
app.post('/gateway/:device/admin-move-down', (req, res) => {
  res.json({ success: sendCommand(req.params.device, 'admin-move-down') });
});

// ---------- WEBSOCKET HANDLING ----------

wss.on('connection', (ws) => {
  console.log('New WebSocket connection');

  ws.on('message', (msg) => {
    try {
      const data = JSON.parse(msg.toString());

      // Validate message structure
      if (!data.type) {
        ws.send(JSON.stringify({ 
          type: 'error', 
          code: 400, 
          msg: 'Invalid or missing type field' 
        }));
        return;
      }

      if (data.type !== 'register') {
        ws.send(JSON.stringify({ 
          type: 'error', 
          code: 400, 
          msg: 'Invalid type field. Expected "register"' 
        }));
        return;
      }

      if (!data.action) {
        ws.send(JSON.stringify({ 
          type: 'error', 
          code: 400, 
          msg: 'Invalid or missing action field' 
        }));
        return;
      }

      if (data.action !== 'auth') {
        ws.send(JSON.stringify({ 
          type: 'error', 
          code: 400, 
          msg: 'Invalid action field. Expected "auth"' 
        }));
        return;
      }

      if (!data.device || typeof data.device !== 'string' || data.device.trim() === '') {
        ws.send(JSON.stringify({ 
          type: 'error', 
          code: 400, 
          msg: 'Invalid or missing device field' 
        }));
        return;
      }

      // Handle registration/auth
      const device = data.device.trim();
      if (!registeredDevices.has(device)) {
        ws.send(JSON.stringify({ 
          type: 'error', 
          code: 403, 
          msg: 'Device not registered via HTTP' 
        }));
        console.log(`Rejected unregistered device: ${device}`);
        ws.close();
        return;
      }

      activeConnections.set(device, ws);
      ws.deviceId = device;
      ws.send(JSON.stringify({ 
        type: 'success', 
        code: 200, 
        msg: `Device ${device} authenticated` 
      }));
      console.log(`Device ${device} authenticated`);

    } catch (err) {
      ws.send(JSON.stringify({ 
        type: 'error', 
        code: 400, 
        msg: 'Invalid JSON format' 
      }));
      console.log('Received invalid JSON, sent error response');
    }
  });

  ws.on('close', () => {
    if (ws.deviceId) {
      activeConnections.delete(ws.deviceId);
      console.log(`Device ${ws.deviceId} disconnected`);
    }
  });

  ws.on('error', (err) => {
    console.error('WebSocket error:', err);
  });
});

// ---------- START SERVER ----------

server.listen(PORT, () => {
  console.log(`Server running on ${BASE_URL}`);
  console.log(`📖 Flow Documentation: ${BASE_URL}/documentation`);
  console.log(`📚 API Documentation: ${BASE_URL}/docs`);
  console.log(`💬 WebSocket Messages: ${BASE_URL}/websocket/messages`);
  console.log(`📄 OpenAPI spec: ${BASE_URL}/api-docs.json`);
});
