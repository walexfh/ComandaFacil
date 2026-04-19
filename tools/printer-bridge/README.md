# WFoods Printer Bridge

Programa local que recebe pedidos do WFoods (nuvem) via WebSocket e envia cupons ESC/POS diretamente para impressoras térmicas de rede via TCP.

## Requisitos

- Node.js 18 ou superior → https://nodejs.org/en/download
- Computador conectado à **mesma rede local** das impressoras
- Impressoras térmicas com interface de rede e porta TCP 9100 aberta

## Instalação

```bash
# 1. Entre na pasta
cd tools/printer-bridge

# 2. Instale as dependências
npm install

# 3. Configure (preencha com suas credenciais)
cp config.example.json config.json
# Edite config.json com seu editor de texto
```

## Configuração (config.json)

```json
{
  "serverUrl": "https://seu-app.replit.app",
  "tenantSlug": "meu-restaurante",
  "email": "admin@meurestaurante.com",
  "password": "suasenha"
}
```

Você também pode baixar o `config.json` pré-preenchido (com serverUrl e tenantSlug) direto do painel admin → Impressoras → **Baixar config.json**.

## Executar

```bash
node bridge.js
```

Saída esperada:
```
╔══════════════════════════════════════════╗
║  WFoods ComandaFácil — Printer Bridge    ║
╚══════════════════════════════════════════╝
   Servidor: https://seu-app.replit.app
   Tenant:   meu-restaurante

🔑  Autenticando como admin@...
✅  Autenticado — tenant #5
🖨️   Impressoras carregadas: 2 configuradas com IP
     🍳 Cozinha (cozinha) → 192.168.0.120:9100
     🍺 Bar (bar) → 192.168.0.121:9100
🔌  Conectando ao WebSocket: wss://seu-app.replit.app/ws
✅  WebSocket conectado — inscrevendo no tenant #5
```

Quando um pedido chega:
```
📋  Pedido #42 recebido — 3 item(s)
✅  🍳 Cozinha (192.168.0.120:9100) — impresso
✅  🍺 Bar (192.168.0.121:9100) — impresso
```

## Rodar como serviço (sempre ligado)

### Linux com systemd

```ini
# /etc/systemd/system/wfoods-bridge.service
[Unit]
Description=WFoods Printer Bridge
After=network.target

[Service]
Type=simple
User=ubuntu
WorkingDirectory=/home/ubuntu/printer-bridge
ExecStart=/usr/bin/node bridge.js
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl enable wfoods-bridge
sudo systemctl start wfoods-bridge
sudo systemctl status wfoods-bridge
```

### Windows — pm2

```bash
npm install -g pm2
pm2 start bridge.js --name wfoods-bridge
pm2 save
pm2 startup
```

## Configuração de IPs no Painel Admin

Os IPs e portas das impressoras são configurados no painel web:
**Admin → Impressoras → clique no lápis → preencha IP e Porta → Salvar**

O bridge atualiza as configurações automaticamente a cada 5 minutos — não precisa reiniciar.

## Solução de problemas

| Erro | Causa provável | Solução |
|------|---------------|---------|
| `ECONNREFUSED` | Impressora desligada ou IP errado | Verifique se a impressora está ligada e o IP está correto |
| `Timeout` | Firewall bloqueando porta 9100 | Libere a porta 9100 na impressora e no roteador |
| `Login falhou` | Credenciais incorretas | Verifique email/senha no config.json |
| `WebSocket desconectado` | Queda de internet | O bridge reconecta automaticamente |
