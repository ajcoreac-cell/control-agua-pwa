// src/utils/pdfFacturas.js
import { jsPDF } from 'jspdf';

/**
 * Dibuja una factura dentro de un bloque específico de la página.
 */
function dibujarFactura(doc, factura, yOffset = 10) {
  const margenX = 14;
  const anchoUtil = 182;

  doc.setDrawColor(30, 58, 138);
  doc.setLineWidth(0.5);
  doc.rect(margenX, yOffset, anchoUtil, 120);

  // Encabezado
  doc.setFillColor(29, 78, 216);
  doc.rect(margenX, yOffset, anchoUtil, 20, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text('FACTURA DE SERVICIO DE AGUA', margenX + 6, yOffset + 9);

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text('Comité / Administración de Agua Potable', margenX + 6, yOffset + 15);

  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text(`PERÍODO: ${factura.periodo}`, margenX + anchoUtil - 6, yOffset + 9, { align: 'right' });
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.text(`Estado: ${factura.estado_pago}`, margenX + anchoUtil - 6, yOffset + 15, { align: 'right' });

  // Datos del cliente
  doc.setTextColor(30, 41, 59);
  let y = yOffset + 29;
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.text('Cliente:', margenX + 6, y);
  doc.setFont('helvetica', 'normal');
  doc.text(factura.nombre_completo || 'N/A', margenX + 24, y);

  doc.setFont('helvetica', 'bold');
  doc.text('Contrato:', margenX + 125, y);
  doc.setFont('helvetica', 'normal');
  doc.text(factura.codigo_contrato || 'N/A', margenX + 143, y);

  y += 6;
  doc.setFont('helvetica', 'bold');
  doc.text('Dirección:', margenX + 6, y);
  doc.setFont('helvetica', 'normal');
  doc.text((factura.direccion || 'Sin dirección').slice(0, 55), margenX + 24, y);

  doc.setFont('helvetica', 'bold');
  doc.text('Medidor:', margenX + 125, y);
  doc.setFont('helvetica', 'normal');
  doc.text(factura.numero_serie || 'N/A', margenX + 143, y);

  y += 6;
  doc.setFont('helvetica', 'bold');
  doc.text('Sector:', margenX + 6, y);
  doc.setFont('helvetica', 'normal');
  doc.text(factura.sector || 'Sin sector', margenX + 24, y);

  doc.setFont('helvetica', 'bold');
  doc.text('F. Lectura:', margenX + 125, y);
  doc.setFont('helvetica', 'normal');
  doc.text(factura.fecha_lectura || '', margenX + 143, y);

  // Tabla de lecturas y consumo
  y += 10;
  doc.setFillColor(241, 245, 249);
  doc.rect(margenX + 6, y, anchoUtil - 12, 9, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('Lectura Anterior', margenX + 16, y + 6);
  doc.text('Lectura Actual', margenX + 68, y + 6);
  doc.text('Consumo (m³)', margenX + 116, y + 6);
  doc.text('Estado', margenX + 154, y + 6);

  y += 15;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(`${factura.lectura_anterior} m³`, margenX + 16, y);
  doc.text(`${factura.lectura_actual} m³`, margenX + 68, y);
  doc.setFont('helvetica', 'bold');
  doc.text(`${factura.consumo_m3} m³`, margenX + 116, y);
  doc.setFont('helvetica', 'normal');
  doc.text(factura.estado_pago, margenX + 154, y);

  y += 10;
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(`Observaciones: ${factura.observacion || 'Ninguna'}`, margenX + 6, y);

  // Total a Pagar
  y += 8;
  doc.setFillColor(239, 246, 255);
  doc.setDrawColor(147, 197, 253);
  doc.rect(margenX + 6, y, anchoUtil - 12, 18, 'FD');

  doc.setTextColor(30, 58, 138);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text('TOTAL FACTURADO:', margenX + 12, y + 11.5);

  doc.setFontSize(15);
  doc.text(`C$ ${Number(factura.monto_facturado).toFixed(2)}`, margenX + anchoUtil - 12, y + 12, {
    align: 'right'
  });

  doc.setTextColor(100, 116, 139);
  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'italic');
  doc.text(
    'Favor conservar este comprobante. Para consultas o reclamos, preséntelo en oficina.',
    margenX + anchoUtil / 2,
    yOffset + 114,
    { align: 'center' }
  );
}

/**
 * 1. Genera un PDF individual de factura
 */
export function descargarFacturaIndividual(factura) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });
  dibujarFactura(doc, factura, 12);
  doc.save(`Factura_${factura.codigo_contrato}_${factura.periodo}.pdf`);
}

/**
 * 2. Genera un solo PDF con TODAS las facturas (2 por hoja tamaño carta)
 */
export function descargarTodasLasFacturas(facturas, periodo = '') {
  if (!facturas || facturas.length === 0) return;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });

  facturas.forEach((factura, index) => {
    if (index > 0 && index % 2 === 0) {
      doc.addPage();
    }
    const esSegundaEnHoja = index % 2 === 1;
    const yOffset = esSegundaEnHoja ? 146 : 12;

    dibujarFactura(doc, factura, yOffset);

    if (!esSegundaEnHoja && index + 1 < facturas.length) {
      doc.setDrawColor(148, 163, 184);
      doc.setLineDashPattern([2, 2], 0);
      doc.line(10, 139, 206, 139);
      doc.setLineDashPattern([], 0);
    }
  });

  const sufijo = periodo || new Date().toISOString().slice(0, 7);
  doc.save(`Facturas_Lote_${sufijo}.pdf`);
}

/**
 * Construye el recibo de pago en formato TICKET TÉRMICO (80mm de ancho)
 * Blanco y negro puro, fuente courier, una sola tirilla continua.
 */
function construirReciboDoc(recibo) {
  const anchoTicket = 80; // Cambia a 58 si tu impresora es de 58mm
  const margen = 5;
  const anchoUtil = anchoTicket - margen * 2;
  const centro = anchoTicket / 2;

  // Altura base estimada (se ajusta según si trae notas o saldo restante)
  const tieneNotas = Boolean(recibo.notas);
  const tieneSaldo = recibo.saldoRestante !== undefined && recibo.saldoRestante !== null;
  const altoTicket = 128 + (tieneNotas ? 12 : 0) + (tieneSaldo ? 6 : 0);

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [anchoTicket, altoTicket]
  });

  doc.setTextColor(0, 0, 0);
  doc.setDrawColor(0, 0, 0);
  doc.setFont('courier', 'normal');

  const lineaPunteada = (posY) => {
    doc.setLineDashPattern([1, 1], 0);
    doc.line(margen, posY, anchoTicket - margen, posY);
    doc.setLineDashPattern([], 0);
  };

  let y = 8;

  // Encabezado centrado
  doc.setFont('courier', 'bold');
  doc.setFontSize(11);
  doc.text('CONTROL DE AGUA POTABLE', centro, y, { align: 'center' });

  y += 4.5;
  doc.setFont('courier', 'normal');
  doc.setFontSize(8.5);
  doc.text('COMPROBANTE OFICIAL DE PAGO', centro, y, { align: 'center' });

  y += 4;
  lineaPunteada(y);

  // Número de recibo y fecha
  y += 5;
  doc.setFont('courier', 'bold');
  doc.setFontSize(10);
  doc.text(`RECIBO: ${recibo.numeroRecibo || 'REC-000'}`, centro, y, { align: 'center' });

  y += 4.5;
  doc.setFont('courier', 'normal');
  doc.setFontSize(8);
  doc.text(`Fecha: ${recibo.fecha || ''}`, centro, y, { align: 'center' });

  y += 4;
  lineaPunteada(y);

  // Datos del cliente
  y += 5;
  doc.setFontSize(8.5);
  doc.setFont('courier', 'bold');
  doc.text('CLIENTE:', margen, y);
  y += 4;
  doc.setFont('courier', 'normal');
  const nombreLineas = doc.splitTextToSize(recibo.cliente || 'N/A', anchoUtil);
  doc.text(nombreLineas, margen, y);
  y += nombreLineas.length * 4;

  // Pares clave-valor alineados izquierda / derecha
  const fila = (etiqueta, valor) => {
    doc.setFont('courier', 'bold');
    doc.text(etiqueta, margen, y);
    doc.setFont('courier', 'normal');
    doc.text(String(valor), anchoTicket - margen, y, { align: 'right' });
    y += 4.5;
  };

  y += 1;
  fila('CONTRATO:', recibo.contrato || 'N/A');
  fila('PERIODO:', recibo.periodo || 'N/A');
  fila('CONSUMO:', `${recibo.consumo ?? 0} m3`);
  fila('METODO:', recibo.metodoPago || 'EFECTIVO');

  if (tieneNotas) {
    y += 1;
    doc.setFont('courier', 'bold');
    doc.text('NOTAS:', margen, y);
    y += 3.8;
    doc.setFont('courier', 'normal');
    doc.setFontSize(7.5);
    const notasLineas = doc.splitTextToSize(recibo.notas, anchoUtil);
    doc.text(notasLineas, margen, y);
    y += notasLineas.length * 3.5;
    doc.setFontSize(8.5);
  }

  y += 1.5;
  lineaPunteada(y);

  // Total pagado
  y += 6.5;
  doc.setFont('courier', 'bold');
  doc.setFontSize(11);
  doc.text('PAGADO:', margen, y);
  doc.text(`C$ ${Number(recibo.montoPagado || 0).toFixed(2)}`, anchoTicket - margen, y, {
    align: 'right'
  });

  if (tieneSaldo) {
    y += 5;
    doc.setFont('courier', 'normal');
    doc.setFontSize(8.5);
    doc.text('SALDO RESTANTE:', margen, y);
    doc.text(`C$ ${Number(recibo.saldoRestante).toFixed(2)}`, anchoTicket - margen, y, {
      align: 'right'
    });
  }

  y += 5;
  lineaPunteada(y);

  // Firma
  y += 12;
  doc.line(margen + 8, y, anchoTicket - margen - 8, y);
  y += 3.8;
  doc.setFont('courier', 'normal');
  doc.setFontSize(7.5);
  doc.text('Firma / Sello de Caja', centro, y, { align: 'center' });

  // Pie de ticket
  y += 7;
  doc.text('Gracias por su pago puntual.', centro, y, { align: 'center' });
  y += 3.5;
  doc.text('Conserve este recibo.', centro, y, { align: 'center' });

  return doc;
}

/**
 * 3. Abre el recibo PDF (ticket 80mm) en una pestaña nueva para verlo o imprimirlo
 */
export function verReciboPDF(recibo) {
  const doc = construirReciboDoc(recibo);
  const blobUrl = doc.output('bloburl');
  window.open(blobUrl, '_blank');
}

/**
 * 4. Descarga el recibo PDF directamente
 */
export function descargarReciboPDF(recibo) {
  const doc = construirReciboDoc(recibo);
  const nombre = `Recibo_${recibo.numeroRecibo || 'pago'}.pdf`;
  doc.save(nombre);
}
