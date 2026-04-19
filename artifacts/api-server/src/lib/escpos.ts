const ESC = 0x1b;
const GS  = 0x1d;
const LF  = 0x0a;
const NUL = 0x00;

function bytes(...args: number[]): Buffer {
  return Buffer.from(args);
}

function text(str: string): Buffer {
  return Buffer.from(str, "latin1");
}

function init(): Buffer {
  return bytes(ESC, 0x40);
}

function align(a: "left" | "center" | "right"): Buffer {
  const n = a === "left" ? 0 : a === "center" ? 1 : 2;
  return bytes(ESC, 0x61, n);
}

function bold(on: boolean): Buffer {
  return bytes(ESC, 0x45, on ? 1 : 0);
}

function doubleHeight(on: boolean): Buffer {
  return bytes(GS, 0x21, on ? 0x11 : 0x00);
}

function feed(lines = 1): Buffer {
  return bytes(ESC, 0x64, lines);
}

function cut(): Buffer {
  return bytes(GS, 0x56, 0x41, 0x10);
}

function line(str = ""): Buffer {
  return Buffer.concat([text(str), bytes(LF)]);
}

function separator(char = "-", width = 32): Buffer {
  return line(char.repeat(width));
}

function encode(str: string): string {
  return str
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\x20-\x7E]/g, "?");
}

function padRight(str: string, width: number): string {
  const s = encode(str).slice(0, width);
  return s + " ".repeat(Math.max(0, width - s.length));
}

function padLeft(str: string, width: number): string {
  const s = encode(str).slice(0, width);
  return " ".repeat(Math.max(0, width - s.length)) + s;
}

export type OrderItem = {
  productName: string;
  quantity: number;
  notes?: string | null;
};

export type OrderTicketData = {
  tenantName: string;
  sectorLabel: string;
  sectorEmoji: string;
  orderNumber: number;
  tableNumber?: number | null;
  waiterName?: string | null;
  customerName?: string | null;
  items: OrderItem[];
  createdAt: Date;
};

export function buildOrderTicket(data: OrderTicketData): Buffer {
  const now = data.createdAt;
  const dateStr = now.toLocaleDateString("pt-BR");
  const timeStr = now.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

  const parts: Buffer[] = [
    init(),
    align("center"),
    bold(true),
    doubleHeight(true),
    line(encode(data.sectorEmoji + " " + data.sectorLabel).toUpperCase()),
    doubleHeight(false),
    bold(false),
    line(encode(data.tenantName)),
    separator(),
    align("left"),
    bold(true),
    line(`Pedido #${data.orderNumber}`),
    bold(false),
    line(`Data: ${dateStr}  Hora: ${timeStr}`),
  ];

  if (data.tableNumber) {
    parts.push(line(`Mesa: ${data.tableNumber}`));
  }
  if (data.waiterName) {
    parts.push(line(`Garcom: ${encode(data.waiterName)}`));
  }
  if (data.customerName) {
    parts.push(line(`Cliente: ${encode(data.customerName)}`));
  }

  parts.push(separator("="));
  parts.push(bold(true), line("ITENS:"), bold(false));

  for (const item of data.items) {
    const qty = String(item.quantity).padStart(2, " ");
    const name = encode(item.productName);
    parts.push(line(`${qty}x ${name}`));
    if (item.notes && item.notes.trim()) {
      parts.push(line(`   >> ${encode(item.notes)}`));
    }
  }

  parts.push(separator());
  parts.push(feed(3));
  parts.push(cut());

  return Buffer.concat(parts);
}

export type FechamentoTicketData = {
  tenantName: string;
  period: string;
  totals: Record<string, number>;
  grandTotal: number;
  orderCount: number;
  generatedAt: Date;
};

export function buildFechamentoTicket(data: FechamentoTicketData): Buffer {
  const dateStr = data.generatedAt.toLocaleDateString("pt-BR");
  const timeStr = data.generatedAt.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

  const parts: Buffer[] = [
    init(),
    align("center"),
    bold(true),
    doubleHeight(true),
    line("FECHAMENTO DE CAIXA"),
    doubleHeight(false),
    line(encode(data.tenantName)),
    separator(),
    align("left"),
    line(`Periodo: ${encode(data.period)}`),
    line(`Gerado: ${dateStr} ${timeStr}`),
    line(`Pedidos: ${data.orderCount}`),
    separator("="),
    bold(true),
    line("TOTAIS POR FORMA:"),
    bold(false),
  ];

  const LABEL_MAP: Record<string, string> = {
    dinheiro: "Dinheiro",
    cartao_credito: "Cartao Credito",
    cartao_debito: "Cartao Debito",
    pix: "PIX",
    outros: "Outros",
  };

  for (const [method, amount] of Object.entries(data.totals)) {
    if (amount <= 0) continue;
    const label = padRight(LABEL_MAP[method] ?? encode(method), 18);
    const value = padLeft(`R$ ${amount.toFixed(2)}`, 12);
    parts.push(line(`${label}${value}`));
  }

  parts.push(separator("="));
  parts.push(bold(true));
  const totalLabel = padRight("TOTAL GERAL:", 18);
  const totalValue = padLeft(`R$ ${data.grandTotal.toFixed(2)}`, 12);
  parts.push(line(`${totalLabel}${totalValue}`));
  parts.push(bold(false));
  parts.push(separator());
  parts.push(feed(4));
  parts.push(cut());

  return Buffer.concat(parts);
}
