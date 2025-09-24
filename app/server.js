const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const net = require('net');
const path = require('path');
const cors = require('cors');

// Konfigürasyon
const CONFIG = {
    HTTP_PORT: process.env.HTTP_PORT || 3000,
    TCP_PORT: process.env.TCP_PORT || 8080,
    WEB_PORT: process.env.WEB_PORT || 3001
};

// Express app oluştur
const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
    cors: {
        origin: "*",
        methods: ["GET", "POST"]
    }
});

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

// Ana sayfa
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// HTTP trafiği izleme middleware
app.use((req, res, next) => {
    const startTime = Date.now();
    const clientIP = req.ip || req.connection.remoteAddress || req.socket.remoteAddress || 
                    (req.connection.socket ? req.connection.socket.remoteAddress : null);
    
    // Request bilgilerini logla
    const requestData = {
        timestamp: new Date().toISOString(),
        method: req.method,
        url: req.url,
        headers: req.headers,
        body: req.body,
        ip: clientIP,
        userAgent: req.get('User-Agent')
    };
    
    // WebSocket ile client'lara gönder
    io.emit('http-request', requestData);
    
    // Response'u yakala
    const originalSend = res.send;
    res.send = function(body) {
        const responseData = {
            timestamp: new Date().toISOString(),
            statusCode: res.statusCode,
            headers: res.getHeaders(),
            body: body,
            responseTime: Date.now() - startTime,
            requestId: requestData.timestamp
        };
        
        io.emit('http-response', responseData);
        originalSend.call(this, body);
    };
    
    next();
});

// Test HTTP endpoint'leri
app.get('/api/test', (req, res) => {
    res.json({ 
        message: 'Test endpoint çalışıyor!', 
        timestamp: new Date().toISOString(),
        ip: req.ip || req.connection.remoteAddress
    });
});

app.post('/api/echo', (req, res) => {
    res.json({ 
        echo: req.body,
        timestamp: new Date().toISOString(),
        ip: req.ip || req.connection.remoteAddress
    });
});

app.get('/api/status', (req, res) => {
    res.json({
        status: 'OK',
        uptime: process.uptime(),
        memory: process.memoryUsage(),
        timestamp: new Date().toISOString(),
        ports: {
            http: CONFIG.HTTP_PORT,
            tcp: CONFIG.TCP_PORT,
            web: CONFIG.WEB_PORT
        }
    });
});

// TCP Server oluştur
const tcpServer = net.createServer();
const tcpClients = new Map();
let clientIdCounter = 0;

tcpServer.on('connection', (socket) => {
    const clientId = ++clientIdCounter;
    const clientInfo = {
        id: clientId,
        ip: socket.remoteAddress,
        port: socket.remotePort,
        connectedAt: new Date().toISOString()
    };
    
    tcpClients.set(clientId, { socket, info: clientInfo });
    
    // TCP bağlantı bilgisini WebSocket ile gönder
    io.emit('tcp-connection', {
        type: 'connected',
        client: clientInfo
    });
    
    console.log(`TCP Client bağlandı: ${clientInfo.ip}:${clientInfo.port} (ID: ${clientId})`);
    
    socket.on('data', (data) => {
        const message = {
            timestamp: new Date().toISOString(),
            clientId: clientId,
            clientIP: clientInfo.ip,
            clientPort: clientInfo.port,
            data: data.toString(),
            type: 'received',
            size: data.length
        };
        
        console.log(`TCP Mesaj alındı (${clientId}): ${data.toString()}`);
        io.emit('tcp-message', message);
        
        // Echo yanıtı gönder
        const response = `Echo: ${data.toString()}`;
        socket.write(response);
        
        const responseMessage = {
            timestamp: new Date().toISOString(),
            clientId: clientId,
            clientIP: clientInfo.ip,
            clientPort: clientInfo.port,
            data: response,
            type: 'sent',
            size: response.length
        };
        
        io.emit('tcp-message', responseMessage);
    });
    
    socket.on('close', () => {
        console.log(`TCP Client bağlantısı kesildi: ${clientInfo.ip}:${clientInfo.port} (ID: ${clientId})`);
        tcpClients.delete(clientId);
        
        io.emit('tcp-connection', {
            type: 'disconnected',
            client: clientInfo
        });
    });
    
    socket.on('error', (err) => {
        console.error(`TCP Socket hatası (${clientId}):`, err.message);
        tcpClients.delete(clientId);
        
        io.emit('tcp-connection', {
            type: 'error',
            client: clientInfo,
            error: err.message
        });
    });
});

// WebSocket bağlantıları
io.on('connection', (socket) => {
    console.log('WebSocket client bağlandı:', socket.id);
    
    // Mevcut TCP client'ları gönder
    socket.emit('tcp-clients', Array.from(tcpClients.values()).map(client => client.info));
    
    socket.on('send-tcp-message', (data) => {
        const { clientId, message } = data;
        const client = tcpClients.get(clientId);
        
        if (client && client.socket) {
            client.socket.write(message);
            
            const messageData = {
                timestamp: new Date().toISOString(),
                clientId: clientId,
                clientIP: client.info.ip,
                clientPort: client.info.port,
                data: message,
                type: 'sent',
                size: message.length
            };
            
            io.emit('tcp-message', messageData);
        }
    });
    
    socket.on('disconnect', () => {
        console.log('WebSocket client bağlantısı kesildi:', socket.id);
    });
});

// Sunucuları başlat
server.listen(CONFIG.WEB_PORT, () => {
    console.log(`🌐 Web arayüzü: http://localhost:${CONFIG.WEB_PORT}`);
});

app.listen(CONFIG.HTTP_PORT, () => {
    console.log(`📡 HTTP Server: http://localhost:${CONFIG.HTTP_PORT}`);
});

tcpServer.listen(CONFIG.TCP_PORT, () => {
    console.log(`🔌 TCP Server: localhost:${CONFIG.TCP_PORT}`);
});

console.log('\n📊 Network Traffic Monitor başlatıldı!');
console.log('─────────────────────────────────────────');
console.log(`🌐 Web Arayüzü: http://localhost:${CONFIG.WEB_PORT}`);
console.log(`📡 HTTP API: http://localhost:${CONFIG.HTTP_PORT}`);
console.log(`🔌 TCP Server: localhost:${CONFIG.TCP_PORT}`);
console.log('─────────────────────────────────────────');
console.log('\nTest için:');
console.log(`curl http://localhost:${CONFIG.HTTP_PORT}/api/test`);
console.log(`telnet localhost ${CONFIG.TCP_PORT}`);
