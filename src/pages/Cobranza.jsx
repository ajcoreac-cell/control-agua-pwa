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
 * Construye el documento PDF del recibo de pago en UNA SOLA HOJA (media carta)
 */
function construirReciboDoc(recibo) {
  // Formato exacto: media hoja carta (216mm x 139mm) -> SIEMPRE 1 hoja
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: [139, 216]
  });

  const margenX = 12;
  const anchoUtil = 192;

  // Borde exterior
  doc.setDrawColor(4, 120, 87); // Verde esmeralda
  doc.setLineWidth(0.6);
  doc.rect(margenX, 10, anchoUtil, 118);

  // Encabezado
  doc.setFillColor(4, 120, 87);
  doc.rect(margenX, 10, anchoUtil, 22, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text('RECIBO OFICIAL DE PAGO', margenX + 6, 20);

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text('Control de Agua Potable — Comprobante de Caja', margenX + 6, 27);

  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text(recibo.numeroRecibo || 'REC-000', margenX + anchoUtil - 6, 20, { align: 'right' });

  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.text(`Fecha: ${recibo.fecha || ''}`, margenX + anchoUtil - 6, 27, { align: 'right' });

  // Datos del cliente y factura
  doc.setTextColor(30, 41, 59);
  let y = 43;
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text('Recibimos de:', margenX + 6, y);
  doc.setFont('helvetica', 'normal');
  doc.text(recibo.cliente || 'N/A', margenX + 34, y);

  doc.setFont('helvetica', 'bold');
  doc.text('Contrato:', margenX + 135, y);
  doc.setFont('helvetica', 'normal');
  doc.text(recibo.contrato || 'N/A', margenX + 155, y);

  y += 9;
  doc.setFont('helvetica', 'bold');
  doc.text('Período:', margenX + 6, y);
  doc.setFont('helvetica', 'normal');
  doc.text(recibo.periodo || 'N/A', margenX + 34, y);

  doc.setFont('helvetica', 'bold');
  doc.text('Consumo:', margenX + 75, y);
  doc.setFont('helvetica', 'normal');
  doc.text(`${recibo.consumo ?? 0} m³`, margenX + 96, y);

  doc.setFont('helvetica', 'bold');
  doc.text('Método:', margenX + 135, y);
  doc.setFont('helvetica', 'normal');
  doc.text(recibo.metodoPago || 'EFECTIVO', margenX + 155, y);

  if (recibo.notas) {
    y += 8;
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(`Notas: ${recibo.notas.slice(0, 95)}`, margenX + 6, y);
  }

  // Caja destacada de monto pagado
  y = 70;
  doc.setFillColor(236, 253, 245);
  doc.setDrawColor(110, 231, 183);
  doc.rect(margenX + 6, y, anchoUtil - 12, 22, 'FD');

  doc.setTextColor(6, 95, 70);
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('MONTO PAGADO:', margenX + 12, y + 13.5);

  doc.setFontSize(17);
  doc.text(`C$ ${Number(recibo.montoPagado || 0).toFixed(2)}`, margenX + anchoUtil - 12, y + 14, {
    align: 'right'
  });

  // Saldo restante si viene informado
  if (recibo.saldoRestante !== undefined && recibo.saldoRestante !== null) {
    doc.setFontSize(9.5);
    doc.setTextColor(71, 85, 105);
    doc.setFont('helvetica', 'normal');
    doc.text(
      `Saldo restante del período: C$ ${Number(recibo.saldoRestante).toFixed(2)}`,
      margenX + anchoUtil - 6,
      y + 29,
      { align: 'right' }
    );
  }

  // Línea de firma y pie
  doc.setDrawColor(148, 163, 184);
  doc.line(margenX + 6, 114, margenX + 70, 114);
  doc.setTextColor(100, 116, 139);
  doc.setFontSize(8);
  doc.text('Firma / Sello de Caja', margenX + 20, 119);

  doc.setFont('helvetica', 'italic');
  doc.text(
    'Gracias por su pago puntual. Conserve este recibo como comprobante.',
    margenX + anchoUtil - 6,
    119,
    { align: 'right' }
  );

  return doc;
}

/**
 * 3. Abre el recibo PDF en una pestaña nueva para verlo o imprimirlo (1 sola hoja)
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
