/*
 * Printable HTML report of a TRAN-ALL run, opened in a new tab.
 */
import { escapeHtml } from "../../assets/js/core/dom.js";
import { FRAME_NAMES, Z_TYPE_NAMES } from "./inegi.js";

// The report is a blob: page, so the font needs an absolute URL. Light "technical drawing" palette
// (tokens.css light theme), fixed here because the sheet is printed and lives outside the app.
const FONT_URL = new URL("../../assets/fonts/michroma-latin.woff2", import.meta.url).href;
const COMPASS = `<svg class="mark" viewBox="0 0 64 64" fill="none" stroke="currentColor" aria-hidden="true"><circle cx="32" cy="32" r="26" stroke-width="4"/><path d="M32 9 40 32H24Z" fill="currentColor" stroke="none"/><path d="M25.5 32h13L32 52Z" stroke-width="3"/><path d="M3 32h8M53 32h8" stroke-width="4"/></svg>`;

const STYLE = `
  @font-face{font-family:Michroma;src:url("${FONT_URL}") format("woff2");font-display:swap}
  :root{color-scheme:light;font-synthesis-weight:none}
  body{margin:0;background:#eef2f5;color:#0f1720;font:14px "Segoe UI Variable Text","Segoe UI",Arial,sans-serif}
  .page{max-width:1180px;margin:auto;padding:40px}
  .brand{display:flex;gap:16px;align-items:center;padding-bottom:16px;border-bottom:2px solid #0e7490}
  .mark{flex:none;width:40px;height:40px;color:#0e7490}
  .brand .eyebrow{margin:0 0 6px;color:#0b6577;font:400 11px/1 Michroma,"Segoe UI",sans-serif;letter-spacing:.14em}
  h1{margin:0;font:400 20px/1.3 Michroma,"Segoe UI",sans-serif}
  .brand p{margin:6px 0 0;color:#38444f}
  .meta{display:grid;grid-template-columns:repeat(4,1fr);gap:1px;margin:24px 0;border:1px solid #d6dde3;background:#d6dde3}
  .meta div{padding:12px;background:#fbfcfd}
  .meta small,th{color:#56626e;font-size:11px;font-weight:600;letter-spacing:.12em;text-transform:uppercase}
  .meta small{display:block}
  .meta strong{display:block;margin-top:4px;font-size:13px}
  .table-wrap{overflow:auto;border:1px solid #d6dde3;border-radius:4px;background:#fbfcfd}
  table{width:100%;border-collapse:collapse;min-width:900px;font-size:12px}
  th,td{border-bottom:1px solid #d6dde3;padding:9px 10px;text-align:left}
  th{background:#f3f6f8}
  th.num{text-align:right}
  td.num{font-family:"Cascadia Mono",Consolas,monospace;font-variant-numeric:tabular-nums;text-align:right}
  .footer{display:flex;justify-content:space-between;margin-top:16px;color:#56626e;font-size:11px}
  .print{margin-top:20px;padding:8px 16px;border:0;border-radius:3px;background:#0e7490;color:#fff;font:inherit;font-weight:600;cursor:pointer}
  @media print{body{background:#fff}.page{padding:0}.print{display:none}.meta div,.table-wrap,th{background:#fff}.table-wrap{overflow:visible}table{min-width:0;font-size:11px}th,td{padding:6px}th{letter-spacing:.04em}td:first-child{white-space:nowrap}tr{break-inside:avoid}@page{size:landscape;margin:12mm}}
`;

/**
 * @param {object} report  report returned by transformPoints
 * @param {string[]} headers result table headers
 * @param {Array<Array<{text:string,numeric:boolean}>>} rows result table cells
 * @returns {boolean} false when the browser blocked the new tab
 */
export function openReport(report, headers, rows) {
  const config = report.configuration;
  const meta = [
    ["Marco origen", FRAME_NAMES[config.source_frame]],
    ["Marco destino", FRAME_NAMES[config.target_frame]],
    ["Zona UTM", config.zone],
    ["Tipo de Z", Z_TYPE_NAMES[config.z_type]]
  ];
  const generated = new Date(report.finished_at || Date.now()).toLocaleString("es-MX");
  const documentHtml = `<!doctype html><html lang="es-MX"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>Reporte TRAN-ALL</title><style>${STYLE}</style></head><body><div class="page">
<div class="brand">${COMPASS}<div><p class="eyebrow">SHPARRO · TRAN-ALL</p><h1>Reporte de transformación geodésica</h1><p>Servicios oficiales de INEGI${report.route.length ? ` · ruta ${escapeHtml(report.route.join(" → "))}` : ""}</p></div></div>
<section class="meta">${meta.map(([label, value]) => `<div><small>${label}</small><strong>${escapeHtml(value ?? "—")}</strong></div>`).join("")}</section>
<div class="table-wrap"><table><thead><tr>${headers.map((header, i) => `<th${rows[0]?.[i]?.numeric ? ' class="num"' : ""}>${escapeHtml(header)}</th>`).join("")}</tr></thead>
<tbody>${rows.map(row => `<tr>${row.map(cell => `<td${cell.numeric ? ' class="num"' : ""}>${escapeHtml(cell.text)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
<div class="footer"><span>${report.points.length} puntos procesados</span><span>Generado: ${escapeHtml(generated)}</span></div>
<button class="print" onclick="print()">Imprimir o guardar como PDF</button>
</div></body></html>`;
  const url = URL.createObjectURL(new Blob([documentHtml], { type: "text/html" }));
  // "noopener" would make window.open return null even on success, hiding real pop-up blocks.
  const opened = window.open(url, "_blank");
  if (opened) opened.opener = null;
  window.setTimeout(() => URL.revokeObjectURL(url), 60000);
  return Boolean(opened);
}
