const WebSocket = require('ws');

const PORT = 3003;

// Create WebSocket server
const wss = new WebSocket.Server({ port: PORT });

console.log(`WebSocket server running on ws://localhost:${PORT}`);

wss.on('connection', function connection(ws) {
  console.log('New client connected');

  ws.on('message', function incoming(message) {
    try {
      // Try to parse the message as JSON
      const data = JSON.parse(message.toString());
      
      // If parsing succeeds, send success response
      const response = {
        op: 200,
        msg: 'success'
      };
      
      ws.send(JSON.stringify(response));
      console.log('Received valid JSON, sent success response');
      
    } catch (error) {
      // If parsing fails, send error response
      const errorResponse = {
        op: 400,
        msg: 'All format must be in JSON'
      };
      
      ws.send(JSON.stringify(errorResponse));
      console.log('Received invalid JSON, sent error response');
    }
  });

  ws.on('close', function close() {
    console.log('Client disconnected');
  });

  ws.on('error', function error(err) {
    console.error('WebSocket error:', err);
  });
});

