import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

// Session token held strictly in memory (never localStorage/sessionStorage)
let authToken: string | null = null;

export function setSessionToken(token: string | null): void {
  authToken = token;
}

export function getSessionToken(): string | null {
  return authToken;
}

async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };

  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }

  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  get: <T>(url: string) => request<T>(url, { method: 'GET' }),
  post: <T>(url: string, body: unknown) =>
    request<T>(url, { method: 'POST', body: JSON.stringify(body) }),
  put: <T>(url: string, body: unknown) =>
    request<T>(url, { method: 'PUT', body: JSON.stringify(body) }),
  patch: <T>(url: string, body: unknown) =>
    request<T>(url, { method: 'PATCH', body: JSON.stringify(body) }),
  delete: <T>(url: string) => request<T>(url, { method: 'DELETE' }),
};

export function downloadCSV(filename: string, rows: Array<Record<string, unknown>>): void {
  if (!rows.length) return;
  const headers = Object.keys(rows[0]);
  const escape = (val: unknown) => {
    const s = val == null ? '' : String(val);
    return `"${s.replace(/"/g, '""')}"`;
  };
  const csv = [
    headers.join(','),
    ...rows.map((r) => headers.map((h) => escape(r[h])).join(',')),
  ].join('\n');

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function downloadPDF(
  filename: string,
  title: string,
  rows: Array<Record<string, unknown>>
): void {
  if (!rows.length) return;
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const headers = Object.keys(rows[0]);
  const prettyHeaders = headers.map((h) =>
    h
      .replace(/_/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase())
  );
  const body = rows.map((r) => headers.map((h) => (r[h] == null ? '' : String(r[h]))));

  doc.setFillColor(5, 13, 11);
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 64, 'F');
  doc.setTextColor(0, 255, 156);
  doc.setFontSize(16);
  doc.text('MediStock AI', 36, 28);
  doc.setTextColor(242, 255, 248);
  doc.setFontSize(11);
  doc.text(`${title}  ·  Generated ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC`, 36, 48);

  autoTable(doc, {
    startY: 78,
    head: [prettyHeaders],
    body,
    styles: {
      fontSize: 8,
      cellPadding: 5,
      textColor: [32, 40, 36],
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [9, 23, 18],
      textColor: [0, 255, 156],
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [240, 249, 245],
    },
    margin: { left: 32, right: 32 },
  });

  doc.save(filename);
}
