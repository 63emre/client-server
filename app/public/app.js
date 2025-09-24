// Socket.IO bağlantısı
const socket = io();

// Global değişkenler
let httpLogs = [];
let tcpLogs = [];
let tcpClients = [];

// DOM elemanları
const httpLogsContainer = document.getElementById('http-logs');
const tcpLogsContainer = document.getElementById('tcp-logs');
const tcpClientsContainer = document.getElementById('tcp-clients-list');
const tcpClientSelect = document.getElementById('tcp-client-select');
const connectionStatus = document.getElementById('connection-status');
const tcpClientsCount = document.getElementById('tcp-clients-count');

// Socket bağlantı durumu
socket.on('connect', () => {
    console.log('WebSocket bağlantısı kuruldu');
    connectionStatus.textContent = '🟢 Bağlı';
    connectionStatus.style.color = '#27ae60';
});

socket.on('disconnect', () => {
    console.log('WebSocket bağlantısı kesildi');
    connectionStatus.textContent = '🔴 Bağlantı Kesildi';
    connectionStatus.style.color = '#e74c3c';
});

// HTTP trafiği dinleyicileri
socket.on('http-request', (data) => {
    addHttpLog('request', data);
});

socket.on('http-response', (data) => {
    addHttpLog('response', data);
});

// TCP trafiği dinleyicileri
socket.on('tcp-message', (data) => {
    addTcpLog('message', data);
});

socket.on('tcp-connection', (data) => {
    addTcpLog('connection', data);
    updateTcpClients();
});

socket.on('tcp-clients', (clients) => {
    tcpClients = clients;
    updateTcpClientsUI();
});

// HTTP log ekleme fonksiyonu
function addHttpLog(type, data) {
    const logEntry = createHttpLogEntry(type, data);
    httpLogs.unshift({ type, data, timestamp: new Date() });
    
    // Maksimum 100 log tutarak performansı koruyalım
    if (httpLogs.length > 100) {
        httpLogs = httpLogs.slice(0, 100);
    }
    
    httpLogsContainer.insertAdjacentHTML('afterbegin', logEntry);
    
    // Scroll otomatik en üste
    httpLogsContainer.scrollTop = 0;
}

// TCP log ekleme fonksiyonu
function addTcpLog(type, data) {
    const logEntry = createTcpLogEntry(type, data);
    tcpLogs.unshift({ type, data, timestamp: new Date() });
    
    // Maksimum 100 log tutarak performansı koruyalım
    if (tcpLogs.length > 100) {
        tcpLogs = tcpLogs.slice(0, 100);
    }
    
    tcpLogsContainer.insertAdjacentHTML('afterbegin', logEntry);
    
    // Scroll otomatik en üste
    tcpLogsContainer.scrollTop = 0;
}

// HTTP log entry HTML oluşturma
function createHttpLogEntry(type, data) {
    const timestamp = new Date(data.timestamp).toLocaleTimeString('tr-TR');
    
    if (type === 'request') {
        return `
            <div class="log-entry request">
                <div class="log-header">
                    <div>
                        <span class="log-method">${data.method}</span>
                        <strong>${data.url}</strong>
                        <span class="log-ip">${data.ip}</span>
                    </div>
                    <span class="log-timestamp">${timestamp}</span>
                </div>
                <div class="log-content">Headers: ${JSON.stringify(data.headers, null, 2)}
${data.body && Object.keys(data.body).length > 0 ? '\nBody: ' + JSON.stringify(data.body, null, 2) : ''}</div>
            </div>
        `;
    } else {
        const statusClass = data.statusCode >= 200 && data.statusCode < 300 ? 'success' : 'error';
        return `
            <div class="log-entry response">
                <div class="log-header">
                    <div>
                        <span class="log-status ${statusClass}">${data.statusCode}</span>
                        <strong>Response</strong>
                        <span style="color: #666; font-size: 0.8rem;">${data.responseTime}ms</span>
                    </div>
                    <span class="log-timestamp">${timestamp}</span>
                </div>
                <div class="log-content">Headers: ${JSON.stringify(data.headers, null, 2)}
${data.body ? '\nBody: ' + (typeof data.body === 'string' ? data.body : JSON.stringify(data.body, null, 2)) : ''}</div>
            </div>
        `;
    }
}

// TCP log entry HTML oluşturma
function createTcpLogEntry(type, data) {
    const timestamp = new Date(data.timestamp || Date.now()).toLocaleTimeString('tr-TR');
    
    if (type === 'connection') {
        const connectionType = data.type;
        const client = data.client;
        let className = 'tcp-connection';
        let title = '';
        let content = '';
        
        if (connectionType === 'connected') {
            title = '🟢 Client Bağlandı';
            content = `IP: ${client.ip}:${client.port} (ID: ${client.id})`;
        } else if (connectionType === 'disconnected') {
            title = '🔴 Client Ayrıldı';
            content = `IP: ${client.ip}:${client.port} (ID: ${client.id})`;
        } else if (connectionType === 'error') {
            title = '❌ Bağlantı Hatası';
            content = `IP: ${client.ip}:${client.port} (ID: ${client.id})\nHata: ${data.error}`;
        }
        
        return `
            <div class="log-entry ${className}">
                <div class="log-header">
                    <strong>${title}</strong>
                    <span class="log-timestamp">${timestamp}</span>
                </div>
                <div class="log-content">${content}</div>
            </div>
        `;
    } else {
        const className = data.type === 'received' ? 'tcp-received' : 'tcp-sent';
        const direction = data.type === 'received' ? '📥 Alınan' : '📤 Gönderilen';
        
        return `
            <div class="log-entry ${className}">
                <div class="log-header">
                    <div>
                        <strong>${direction} Mesaj</strong>
                        <span class="log-ip">${data.clientIP}:${data.clientPort} (ID: ${data.clientId})</span>
                        <span style="color: #666; font-size: 0.8rem;">${data.size} bytes</span>
                    </div>
                    <span class="log-timestamp">${timestamp}</span>
                </div>
                <div class="log-content">${data.data}</div>
            </div>
        `;
    }
}

// TCP client'ları güncelleme
function updateTcpClients() {
    // Server'dan güncel client listesini iste
    socket.emit('get-tcp-clients');
}

function updateTcpClientsUI() {
    // Client listesi güncelle
    tcpClientsContainer.innerHTML = '';
    tcpClientSelect.innerHTML = '<option value="">Client Seç</option>';
    
    tcpClients.forEach(client => {
        // Client listesi UI
        const clientElement = document.createElement('div');
        clientElement.className = 'client-item connected';
        clientElement.innerHTML = `
            <strong>ID: ${client.id}</strong> - ${client.ip}:${client.port}
            <br><small>Bağlandı: ${new Date(client.connectedAt).toLocaleString('tr-TR')}</small>
        `;
        tcpClientsContainer.appendChild(clientElement);
        
        // Select dropdown
        const option = document.createElement('option');
        option.value = client.id;
        option.textContent = `ID: ${client.id} (${client.ip}:${client.port})`;
        tcpClientSelect.appendChild(option);
    });
    
    // Bağlı client sayısını güncelle
    tcpClientsCount.textContent = tcpClients.length;
}

// HTTP test fonksiyonları
function testHttpEndpoint() {
    const url = '/api/test';
    fetch(`http://localhost:3000${url}`)
        .then(response => response.json())
        .then(data => {
            console.log('Test isteği başarılı:', data);
        })
        .catch(error => {
            console.error('Test isteği hatası:', error);
        });
}

function sendHttpRequest() {
    const method = document.getElementById('http-method').value;
    const url = document.getElementById('http-url').value;
    const body = document.getElementById('http-body').value;
    
    const options = {
        method: method,
        headers: {
            'Content-Type': 'application/json',
        }
    };
    
    if (body && (method === 'POST' || method === 'PUT')) {
        try {
            options.body = body;
        } catch (e) {
            alert('Geçersiz JSON formatı!');
            return;
        }
    }
    
    fetch(`http://localhost:3000${url}`, options)
        .then(response => response.json())
        .then(data => {
            console.log('HTTP isteği başarılı:', data);
        })
        .catch(error => {
            console.error('HTTP isteği hatası:', error);
        });
}

// TCP mesaj gönderme
function sendTcpMessage() {
    const clientId = parseInt(tcpClientSelect.value);
    const message = document.getElementById('tcp-message').value;
    
    if (!clientId || !message) {
        alert('Lütfen client seçin ve mesaj yazın!');
        return;
    }
    
    socket.emit('send-tcp-message', { clientId, message });
    document.getElementById('tcp-message').value = '';
}

// Log temizleme fonksiyonları
function clearHttpLogs() {
    httpLogs = [];
    httpLogsContainer.innerHTML = '';
}

function clearTcpLogs() {
    tcpLogs = [];
    tcpLogsContainer.innerHTML = '';
}

// Enter tuşu ile mesaj gönderme
document.getElementById('tcp-message').addEventListener('keypress', function(e) {
    if (e.key === 'Enter') {
        sendTcpMessage();
    }
});

// Sayfa yüklendiğinde
document.addEventListener('DOMContentLoaded', function() {
    console.log('Network Traffic Monitor başlatıldı');
    
    // Port bilgilerini güncelle (gerçek portları server'dan alabilirsiniz)
    document.getElementById('http-port').textContent = '3000';
    document.getElementById('tcp-port').textContent = '8080';
});
