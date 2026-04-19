#!/usr/bin/env node
/**
 * WFoods ComandaFácil — Bridge de Impressão Local
 * ------------------------------------------------
 * Roda na rede do restaurante, recebe eventos via WebSocket da nuvem
 * e envia cupons ESC/POS diretamente para as impressoras via TCP.
 *
 * Requisitos: Node.js 16+ e pacote "ws" (npm install)
 * Uso: node bridge.js
 * Config: edite o arquivo config.json (copie de config.example.json)
 */

"use strict";

const net   = require("net");
const path  = require("path");
const fs    = require("fs");
const https = require("https");
const http  = require("http");

// ─── Config ───────────────────────────────────────────────────────────────────

const configPath = path.join(__dirname, "config.json");
if (!fs.existsSync(configPath)) {
  console.error("❌  config.json não encontrado.");
  console.error("    Copie config.example.json para config.json e preencha os dados.");
  process.exit(1);
}
const config = JSON.parse(fs.readFileSync(configPath, "utf8"));
const { serverUrl, tenantSlug, email, password } = config;

if (!serverUrl || !tenantSlug || !email || !password) {
  console.error("❌  config.json incompleto. Preencha: serverUrl, tenantSlug, email, password.");
  process.exit(1);
}

// Remove trailing slash
const BASE = serverUrl.replace(/\/$/, "");
const WS_URL = BASE.replace(/^http/, "ws") + "/ws";

// ─── HTTP helper ───────────────────────────────────────────────────────────────

function request(url, options = {}) {
  return new Promise((resolve, reject) => {
    const mod = url.startsWith("https") ? https : http;
    const req = mod.request(url, {
      method: options.method || "GET",
      headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    }, (res) => {
      let data = "";
      res.on("data", c => data += c);
      res.on("end", () => {
        try { resolve({ status: res.statusCode, body: JSON.parse(data) }); }
        catch { resolve({ status: res.statusCode, body: data }); }
      });
    });
    req.on("error", reject);
    if (options.body) req.write(JSON.stringify(options.body));
    req.end();
  });
}

// ─── Auth ─────────────────────────────────────────────────────────────────────

let authToken = null;
let tenantId  = null;

async function login() {
  console.log(`🔑  Autenticando como ${email}...`);
  const res = await request(`${BASE}/api/auth/admin/login`, {
    method: "POST",
    body: { tenantSlug, email, password },
  });
  if (res.status !== 200) {
    throw new Error(`Login falhou (${res.status}): ${JSON.stringify(res.body)}`);
  }
  authToken = res.body.token;
  tenantId  = res.body.user?.tenantId ?? null;
  if (!tenantId) {
    // Extract from base64 token: userId:tenantId:role:timestamp
    const decoded = Buffer.from(authToken, "base64").toString("utf8");
    tenantId = parseInt(decoded.split(":")[1]);
  }
  console.log(`✅  Autenticado — tenant #${tenantId}`);
}

// ─── Printer configs ──────────────────────────────────────────────────────────

let printerMap = {}; // key => { ip, port, label, emoji }

async function loadPrinters() {
  const res = await request(`${BASE}/api/printers`, {
    headers: { Authorization: `Bearer ${authToken}` },
  });
  if (res.status !== 200) {
    console.warn("⚠️   Não foi possível carregar as impressoras:", res.body);
    return;
  }
  const printers = res.body;
  printerMap = {};
  let count = 0;
  for (const p of printers) {
    if (p.ipAddress) {
      printerMap[p.key] = { ip: p.ipAddress, port: p.port || 9100, label: p.label, emoji: p.emoji };
      count++;
    }
  }
  console.log(`🖨️   Impressoras carregadas: ${count} configuradas com IP`);
  for (const [key, p] of Object.entries(printerMap)) {
    console.log(`     ${p.emoji} ${p.label} (${key}) → ${p.ip}:${p.port}`);
  }
}

// ─── ESC/POS ─────────────────────────────────────────────────────────────────

const ESC = 0x1b, GS = 0x1d, LF = 0x0a;

function b(...args)   { return Buffer.from(args); }
function txt(s)       { return Buffer.from(encode(s), "latin1"); }
function encode(s)    { return String(s).normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^\x20-\x7E]/g,"?"); }
function line(s = "") { return Buffer.concat([txt(s), b(LF)]); }
function sep(c="-",w=32) { return line(c.repeat(w)); }
function init()       { return b(ESC, 0x40); }
function align(a)     { return b(ESC, 0x61, a==="center"?1:a==="right"?2:0); }
function bold(on)     { return b(ESC, 0x45, on?1:0); }
function big(on)      { return b(GS, 0x21, on?0x11:0x00); }
function feed(n=1)    { return b(ESC, 0x64, n); }
function cut()        { return b(GS, 0x56, 0x41, 0x10); }
function padR(s,w)    { s=encode(s).slice(0,w); return s+" ".repeat(Math.max(0,w-s.length)); }
function padL(s,w)    { s=encode(s).slice(0,w); return " ".repeat(Math.max(0,w-s.length))+s; }

function buildOrderTicket({ tenantName, sectorLabel, sectorEmoji, orderNumber, tableNumber, waiterName, customerName, items, createdAt }) {
  const d = new Date(createdAt);
  const date = d.toLocaleDateString("pt-BR");
  const time = d.toLocaleTimeString("pt-BR", { hour:"2-digit", minute:"2-digit" });

  const parts = [
    init(),
    align("center"), bold(true), big(true),
    line(`${encode(sectorEmoji)} ${encode(sectorLabel).toUpperCase()}`),
    big(false), bold(false),
    line(encode(tenantName)),
    sep(),
    align("left"),
    bold(true), line(`Pedido #${orderNumber}`), bold(false),
    line(`Data: ${date}   Hora: ${time}`),
  ];
  if (tableNumber)  parts.push(line(`Mesa: ${tableNumber}`));
  if (waiterName)   parts.push(line(`Garcom: ${encode(waiterName)}`));
  if (customerName) parts.push(line(`Cliente: ${encode(customerName)}`));
  parts.push(sep("="));
  parts.push(bold(true), line("ITENS:"), bold(false));

  for (const item of items) {
    parts.push(line(`${String(item.quantity).padStart(2)} x ${encode(item.productName)}`));
    if (item.notes?.trim()) parts.push(line(`   >> ${encode(item.notes)}`));
  }

  parts.push(sep(), feed(3), cut());
  return Buffer.concat(parts);
}

function buildFechamentoTicket({ tenantName, period, totals, grandTotal, orderCount, generatedAt }) {
  const d = new Date(generatedAt);
  const date = d.toLocaleDateString("pt-BR");
  const time = d.toLocaleTimeString("pt-BR", { hour:"2-digit", minute:"2-digit" });
  const LABELS = { dinheiro:"Dinheiro", cartao_credito:"Cartao Credito", cartao_debito:"Cartao Debito", pix:"PIX", outros:"Outros" };

  const parts = [
    init(),
    align("center"), bold(true), big(true),
    line("FECHAMENTO CAIXA"),
    big(false), bold(false),
    line(encode(tenantName)),
    sep(),
    align("left"),
    line(`Periodo: ${encode(period)}`),
    line(`Gerado:  ${date} ${time}`),
    line(`Pedidos: ${orderCount}`),
    sep("="),
    bold(true), line("TOTAIS:"), bold(false),
  ];

  for (const [method, amount] of Object.entries(totals)) {
    if (amount > 0) {
      parts.push(line(`${padR(LABELS[method]||encode(method), 18)}${padL("R$ "+amount.toFixed(2), 12)}`));
    }
  }

  parts.push(sep("="), bold(true));
  parts.push(line(`${padR("TOTAL GERAL:", 18)}${padL("R$ "+grandTotal.toFixed(2), 12)}`));
  parts.push(bold(false), sep(), feed(4), cut());
  return Buffer.concat(parts);
}

// ─── TCP ─────────────────────────────────────────────────────────────────────

function tcpSend(ip, port, data) {
  return new Promise((resolve, reject) => {
    const sock = new net.Socket();
    let done = false;
    const finish = (err) => {
      if (done) return; done = true;
      sock.destroy();
      err ? reject(err) : resolve();
    };
    sock.setTimeout(6000);
    sock.on("connect", () => sock.write(data, err => err ? finish(err) : sock.end(() => finish())));
    sock.on("timeout", () => finish(new Error("Timeout")));
    sock.on("error", finish);
    sock.connect(port, ip);
  });
}

async function printTo(key, data) {
  const p = printerMap[key];
  if (!p) return;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      await tcpSend(p.ip, p.port, data);
      console.log(`✅  ${p.emoji} ${p.label} (${p.ip}:${p.port}) — impresso`);
      return;
    } catch (err) {
      console.warn(`⚠️   ${p.label} tentativa ${attempt}/3: ${err.message}`);
      if (attempt < 3) await new Promise(r => setTimeout(r, 1500));
    }
  }
  console.error(`❌  ${p.label} — falha após 3 tentativas`);
}

// ─── Event handlers ──────────────────────────────────────────────────────────

function handleOrderNew(order) {
  const { id, items, tableNumber, waiterName, customerName, createdAt } = order;
  console.log(`📋  Pedido #${id} recebido — ${items.length} item(s)`);

  const bySector = {};
  for (const item of items) {
    const sector = item.printSector || "caixa";
    if (!bySector[sector]) bySector[sector] = [];
    bySector[sector].push(item);
  }

  for (const [sector, sectorItems] of Object.entries(bySector)) {
    const printer = printerMap[sector];
    if (!printer) { console.log(`   ⏭  Setor "${sector}" sem impressora configurada`); continue; }

    const ticket = buildOrderTicket({
      tenantName: config.tenantName || tenantSlug,
      sectorLabel: printer.label,
      sectorEmoji: printer.emoji,
      orderNumber: id,
      tableNumber,
      waiterName,
      customerName,
      items: sectorItems,
      createdAt: createdAt || new Date(),
    });

    printTo(sector, ticket);
  }
}

function handleFechamento(fechamento) {
  console.log(`💰  Fechamento de caixa recebido`);
  const caixa = printerMap["caixa"];
  if (!caixa) { console.log("   ⏭  Impressora caixa sem IP configurado"); return; }

  const totals = {};
  let grand = 0;
  if (fechamento.totals && typeof fechamento.totals === "object") {
    for (const [k, v] of Object.entries(fechamento.totals)) {
      totals[k] = parseFloat(v) || 0;
      grand += totals[k];
    }
  } else if (typeof fechamento.grand === "number") {
    grand = fechamento.grand;
  }

  const ticket = buildFechamentoTicket({
    tenantName: config.tenantName || tenantSlug,
    period: fechamento.period || "Hoje",
    totals,
    grandTotal: grand,
    orderCount: fechamento.count || 0,
    generatedAt: new Date(),
  });

  printTo("caixa", ticket);
}

// ─── WebSocket ────────────────────────────────────────────────────────────────

let ws = null;
let reconnectDelay = 2000;
let refreshTimer   = null;

function connect() {
  let WebSocket;
  try { WebSocket = require("ws"); }
  catch {
    console.error("❌  Pacote 'ws' não instalado. Execute: npm install");
    process.exit(1);
  }

  console.log(`🔌  Conectando ao WebSocket: ${WS_URL}`);
  ws = new WebSocket(WS_URL);

  ws.on("open", () => {
    reconnectDelay = 2000;
    console.log(`✅  WebSocket conectado — inscrevendo no tenant #${tenantId}`);
    ws.send(JSON.stringify({ type: "subscribe", tenantId }));

    // Reload printer configs every 5 minutes
    refreshTimer = setInterval(() => {
      console.log("🔄  Atualizando configurações de impressoras...");
      loadPrinters().catch(console.warn);
    }, 5 * 60 * 1000);
  });

  ws.on("message", (raw) => {
    try {
      const msg = JSON.parse(raw.toString());
      if (msg.type === "order:new" && msg.order) handleOrderNew(msg.order);
      else if (msg.type === "caixa:fechamento" && msg.fechamento) handleFechamento(msg.fechamento);
    } catch (err) {
      console.warn("⚠️   Mensagem inválida recebida:", err.message);
    }
  });

  ws.on("close", (code) => {
    clearInterval(refreshTimer);
    console.warn(`⚡  WebSocket desconectado (${code}). Reconectando em ${reconnectDelay/1000}s...`);
    setTimeout(reconnect, reconnectDelay);
    reconnectDelay = Math.min(reconnectDelay * 2, 30000);
  });

  ws.on("error", (err) => {
    console.error("❌  Erro WebSocket:", err.message);
  });
}

async function reconnect() {
  try {
    await login();
    await loadPrinters();
    connect();
  } catch (err) {
    console.error("❌  Falha ao reconectar:", err.message);
    setTimeout(reconnect, reconnectDelay);
    reconnectDelay = Math.min(reconnectDelay * 2, 30000);
  }
}

// ─── Start ────────────────────────────────────────────────────────────────────

async function main() {
  console.log("╔══════════════════════════════════════════╗");
  console.log("║  WFoods ComandaFácil — Printer Bridge    ║");
  console.log("╚══════════════════════════════════════════╝");
  console.log(`   Servidor: ${BASE}`);
  console.log(`   Tenant:   ${tenantSlug}`);
  console.log();

  try {
    await login();
    await loadPrinters();
    connect();
  } catch (err) {
    console.error("❌  Erro ao iniciar:", err.message);
    console.error("    Verifique as configurações em config.json e tente novamente.");
    setTimeout(() => reconnect(), 5000);
  }

  process.on("SIGINT", () => {
    console.log("\n👋  Encerrando bridge...");
    if (ws) ws.close();
    process.exit(0);
  });
}

main();
