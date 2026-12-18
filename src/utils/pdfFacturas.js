// src/utils/pdfFacturas.js
import { jsPDF } from 'jspdf';

/**
 * Dibuja una factura dentro de un bloque específico de la página.
 * yOffset: posición vertical donde empieza la factura (ej: 10 para arriba, 148 para abajo).
 */
function dibujarFactura(doc, factura, yOffset = 10) {
  const margenX = 14;
  const anchoUtil = 182; // Carta (216mm) - 2*17mm aprox

  // Marco exterior de la factura
  doc.setDrawColor(30, 58, 138); // Azul oscuro
  doc.setLineWidth(0.5);
  doc.rect(margenX, yOffset, anchoUtil, 120);

  // Encabezado
  doc.setFillColor(29, 78, 216); // Azul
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

  // Observaciones si existen
  y += 10;
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(`Observaciones: ${factura.observacion || 'Ninguna'}`, margenX + 6, y);

  // Caja de Total a Pagar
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

  // Pie de página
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
 * 1. Genera un PDF individual temporal para un solo cliente
 */
export function descargarFacturaIndividual(factura) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });
  dibujarFactura(doc, factura, 12);
  const nombreArchivo = `Factura_${factura.codigo_contrato}_${factura.periodo}.pdf`;
  doc.save(nombreArchivo);
}

/**
 * 2. Genera un solo PDF con TODAS las facturas (2 por hoja tamaño carta)
 */
export function descargarTodasLasFacturas(facturas, periodo = '') {
  if (!facturas || facturas.length === 0) return;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });

  facturas.forEach((factura, index) => {
    // Si no es la primera y el índice es par, crear nueva página
    if (index > 0 && index % 2 === 0) {
      doc.addPage();
    }

    const esSegundaEnHoja = index % 2 === 1;
    const yOffset = esSegundaEnHoja ? 146 : 12;

    dibujarFactura(doc, factura, yOffset);

    // Línea punteada de corte en el centro de la página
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
