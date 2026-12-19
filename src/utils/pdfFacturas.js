// src/utils/pdfFacturas.js
import { jsPDF } from 'jspdf';

/**
 * Calcula los días entre dos fechas YYYY-MM-DD
 */
function calcularDiasEntreFechas(fechaAnt, fechaAct) {
  if (!fechaAnt || !fechaAct) return null;
  const f1 = new Date(`${fechaAnt}T00:00:00`);
  const f2 = new Date(`${fechaAct}T00:00:00`);
  const diffMs = f2 - f1;
  const dias = Math.round(diffMs / (1000 * 60 * 60 * 24));
  return dias >= 0 ? dias : null;
}

/**
 * Desglosa el consumo en m³ según los tramos de tarifa:
 * Base: C$ 50.00 | 1-10 m³: C$ 15 | 11-20 m³: C$ 22 | >20 m³: C$ 30
 */
function desglosarConsumo(consumoM3) {
  const c = Math.max(0, Number(consumoM3) || 0);
  const tramos = [{ label: 'Cargo fijo base', detalle: '1 mes', subtotal: 50 }];

  const t1 = Math.min(c, 10);
  if (t1 > 0) {
    tramos.push({
      label: 'Tramo 1 (0 - 10 m³)',
      detalle: `${t1} m³ x C$ 15.00`,
      subtotal: Number((t1 * 15).toFixed(2))
    });
  }

  const t2 = Math.min(Math.max(c - 10, 0), 10);
  if (t2 > 0) {
    tramos.push({
      label: 'Tramo 2 (11 - 20 m³)',
      detalle: `${t2} m³ x C$ 22.00`,
      subtotal: Number((t2 * 22).toFixed(2))
    });
  }

  const t3 = Math.max(c - 20, 0);
  if (t3 > 0) {
    tramos.push({
      label: 'Tramo 3 (> 20 m³)',
      detalle: `${t3} m³ x C$ 30.00`,
      subtotal: Number((t3 * 30).toFixed(2))
    });
  }

  return tramos;
}

/**
 * Dibuja una factura dentro de un bloque específico de la página (2 por hoja carta).
 */
function dibujarFactura(doc, factura, yOffset = 10) {
  const margenX = 14;
  const anchoUtil = 182;

  doc.setDrawColor(30, 58, 138);
  doc.setLineWidth(0.5);
  doc.rect(margenX, yOffset, anchoUtil, 124);

  // Encabezado
  doc.setFillColor(29, 78, 216);
  doc.rect(margenX, yOffset, anchoUtil, 18, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('FACTURA DE SERVICIO DE AGUA', margenX + 6, yOffset + 8);

  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.text('Comité / Administración de Agua Potable', margenX + 6, yOffset + 14);

  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'bold');
  doc.text(`PERÍODO: ${factura.periodo}`, margenX + anchoUtil - 6, yOffset + 8, { align: 'right' });
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.text(`Estado: ${factura.estado_pago}`, margenX + anchoUtil - 6, yOffset + 14, { align: 'right' });

  // Datos del cliente
  doc.setTextColor(30, 41, 59);
  let y = yOffset + 25;
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'bold');
  doc.text('Cliente:', margenX + 6, y);
  doc.setFont('helvetica', 'normal');
  doc.text(factura.nombre_completo || 'N/A', margenX + 23, y);

  doc.setFont('helvetica', 'bold');
  doc.text('Contrato:', margenX + 122, y);
  doc.setFont('helvetica', 'normal');
  doc.text(factura.codigo_contrato || 'N/A', margenX + 140, y);

  y += 5;
  doc.setFont('helvetica', 'bold');
  doc.text('Dirección:', margenX + 6, y);
  doc.setFont('helvetica', 'normal');
  doc.text((factura.direccion || 'Sin dirección').slice(0, 52), margenX + 23, y);

  doc.setFont('helvetica', 'bold');
  doc.text('Medidor:', margenX + 122, y);
  doc.setFont('helvetica', 'normal');
  doc.text(factura.numero_serie || 'N/A', margenX + 140, y);

  y += 5;
  doc.setFont('helvetica', 'bold');
  doc.text('Sector:', margenX + 6, y);
  doc.setFont('helvetica', 'normal');
  doc.text(factura.sector || 'Sin sector', margenX + 23, y);

  const diasFacturados =
    factura.dias_facturados ??
    calcularDiasEntreFechas(factura.fecha_lectura_anterior, factura.fecha_lectura);

  doc.setFont('helvetica', 'bold');
  doc.text('F. Lectura:', margenX + 122, y);
  doc.setFont('helvetica', 'normal');
  doc.text(factura.fecha_lectura || '', margenX + 140, y);

  // Tabla de lecturas y días facturados
  y += 7;
  doc.setFillColor(241, 245, 249);
  doc.rect(margenX + 6, y, anchoUtil - 12, 7.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('Lectura Ant.', margenX + 10, y + 5.2);
  doc.text('Lectura Act.', margenX + 46, y + 5.2);
  doc.text('Consumo', margenX + 82, y + 5.2);
  doc.text('Días Facturados', margenX + 114, y + 5.2);
  doc.text('Estado', margenX + 154, y + 5.2);

  y += 12;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`${factura.lectura_anterior} m³`, margenX + 10, y);
  doc.text(`${factura.lectura_actual} m³`, margenX + 46, y);
  doc.setFont('helvetica', 'bold');
  doc.text(`${factura.consumo_m3} m³`, margenX + 82, y);
  doc.setFont('helvetica', 'normal');
  doc.text(diasFacturados !== null ? `${diasFacturados} días` : 'N/A', margenX + 114, y);
  doc.text(factura.estado_pago, margenX + 154, y);

  // Desglose del consumo
  y += 5;
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.3);
  doc.line(margenX + 6, y, margenX + anchoUtil - 6, y);

  y += 4.5;
  doc.setFontSize(7.8);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(71, 85, 105);
  doc.text('DESGLOSE DE CONSUMO', margenX + 6, y);
  doc.text('CÁLCULO', margenX + 90, y);
  doc.text('SUBTOTAL', margenX + anchoUtil - 6, y, { align: 'right' });

  const tramos = desglosarConsumo(factura.consumo_m3);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(30, 41, 59);

  tramos.forEach((t) => {
    y += 4.2;
    doc.text(t.label, margenX + 6, y);
    doc.text(t.detalle, margenX + 90, y);
    doc.text(`C$ ${t.subtotal.toFixed(2)}`, margenX + anchoUtil - 6, y, { align: 'right' });
  });

  // Mostrar ajustes (Notas de Crédito / Débito) si existen en la factura
  if (Array.isArray(factura.ajustes) && factura.ajustes.length > 0) {
    factura.ajustes.forEach((aj) => {
      y += 4;
      const esCredito = aj.tipo === 'CREDITO';
      doc.setTextColor(esCredito ? 6 : 153, esCredito ? 95 : 27, esCredito ? 70 : 27);
      doc.text(`${aj.numero_nota} (${esCredito ? 'Nota de Crédito' : 'Nota de Débito'})`, margenX + 6, y);
      doc.text((aj.motivo || '').slice(0, 28), margenX + 90, y);
      doc.text(
        `${esCredito ? '-' : '+'}C$ ${Number(aj.monto).toFixed(2)}`,
        margenX + anchoUtil - 6,
        y,
        { align: 'right' }
      );
    });
    doc.setTextColor(30, 41, 59);
  }

  // Total Facturado
  y += 5;
  doc.setFillColor(239, 246, 255);
  doc.setDrawColor(147, 197, 253);
  doc.rect(margenX + 6, y, anchoUtil - 12, 11.5, 'FD');

  doc.setTextColor(30, 58, 138);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text('TOTAL FACTURADO (ESTE PERÍODO):', margenX + 10, y + 7.5);

  doc.setFontSize(13);
  doc.text(`C$ ${Number(factura.monto_facturado).toFixed(2)}`, margenX + anchoUtil - 10, y + 8, {
    align: 'right'
  });

  // Sección de Facturas Vencidas debajo del total
  y += 14.5;
  const cantVencidas = Number(factura.facturas_vencidas_cant || 0);
  const montoVencido = Number(factura.facturas_vencidas_monto || 0);

  if (cantVencidas > 0 && montoVencido > 0) {
    const totalAcumulado = Number(factura.monto_facturado) + montoVencido;
    doc.setFillColor(254, 242, 242);
    doc.setDrawColor(248, 113, 113);
    doc.rect(margenX + 6, y, anchoUtil - 12, 10.5, 'FD');

    doc.setTextColor(153, 27, 27);
    doc.setFontSize(8.2);
    doc.setFont('helvetica', 'bold');
    doc.text(
      `TIENE ${cantVencidas} ${cantVencidas === 1 ? 'FACTURA VENCIDA' : 'FACTURAS VENCIDAS'}: C$ ${montoVencido.toFixed(2)}`,
      margenX + 10,
      y + 4.5
    );
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.6);
    doc.text(
      `Total acumulado a pagar (incluyendo vencidas): C$ ${totalAcumulado.toFixed(2)}`,
      margenX + 10,
      y + 8.6
    );
  } else {
    doc.setFillColor(236, 253, 245);
    doc.setDrawColor(110, 231, 183);
    doc.rect(margenX + 6, y, anchoUtil - 12, 8.5, 'FD');

    doc.setTextColor(6, 95, 70);
    doc.setFontSize(8);
    doc.setFont('helvetica', 'bold');
    doc.text('Estado de cuenta: Sin facturas vencidas. ¡Gracias por mantenerse al día!', margenX + 10, y + 5.6);
  }

  // Pie de factura
  doc.setTextColor(100, 116, 139);
  doc.setFontSize(7.2);
  doc.setFont('helvetica', 'italic');
  doc.text(
    'Favor conservar este comprobante. Para consultas o reclamos, preséntelo en oficina.',
    margenX + anchoUtil / 2,
    yOffset + 120,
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
    const yOffset = esSegundaEnHoja ? 148 : 10;

    dibujarFactura(doc, factura, yOffset);

    if (!esSegundaEnHoja && index + 1 < facturas.length) {
      doc.setDrawColor(148, 163, 184);
      doc.setLineDashPattern([2, 2], 0);
      doc.line(10, 140, 206, 140);
      doc.setLineDashPattern([], 0);
    }
  });

  const sufijo = periodo || new Date().toISOString().slice(0, 7);
  doc.save(`Facturas_Lote_${sufijo}.pdf`);
}

/**
 * Construye el recibo de pago en formato TICKET TÉRMICO (80mm de ancho)
 * Refleja automáticamente cualquier Nota de Crédito o Débito aplicada.
 */
function construirReciboDoc(recibo) {
  const anchoTicket = 80;
  const margen = 5;
  const anchoUtil = anchoTicket - margen * 2;
  const centro = anchoTicket / 2;

  const ajustes = Array.isArray(recibo.ajustes) ? recibo.ajustes : [];
  const tieneNotas = Boolean(recibo.notas);
  const tieneSaldo = recibo.saldoRestante !== undefined && recibo.saldoRestante !== null;
  const altoTicket =
    128 +
    (tieneNotas ? 12 : 0) +
    (tieneSaldo ? 6 : 0) +
    (ajustes.length > 0 ? 8 + ajustes.length * 7 : 0);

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
  doc.setFont('courier', 'bold');
  doc.setFontSize(11);
  doc.text('CONTROL DE AGUA POTABLE', centro, y, { align: 'center' });

  y += 4.5;
  doc.setFont('courier', 'normal');
  doc.setFontSize(8.5);
  doc.text('COMPROBANTE OFICIAL DE PAGO', centro, y, { align: 'center' });

  y += 4;
  lineaPunteada(y);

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

  y += 5;
  doc.setFontSize(8.5);
  doc.setFont('courier', 'bold');
  doc.text('CLIENTE:', margen, y);
  y += 4;
  doc.setFont('courier', 'normal');
  const nombreLineas = doc.splitTextToSize(recibo.cliente || 'N/A', anchoUtil);
  doc.text(nombreLineas, margen, y);
  y += nombreLineas.length * 4;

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

  if (ajustes.length > 0) {
    y += 1;
    lineaPunteada(y);
    y += 4;
    doc.setFont('courier', 'bold');
    doc.setFontSize(8);
    doc.text('AJUSTES APLICADOS:', margen, y);
    y += 4;
    doc.setFont('courier', 'normal');
    doc.setFontSize(7.5);
    ajustes.forEach((aj) => {
      const signo = aj.tipo === 'CREDITO' ? '-' : '+';
      doc.text(`${aj.numero_nota} (${aj.tipo})`, margen, y);
      doc.text(`${signo}C$ ${Number(aj.monto).toFixed(2)}`, anchoTicket - margen, y, {
        align: 'right'
      });
      y += 3.5;
    });
    doc.setFontSize(8.5);
  }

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

  y += 12;
  doc.line(margen + 8, y, anchoTicket - margen - 8, y);
  y += 3.8;
  doc.setFont('courier', 'normal');
  doc.setFontSize(7.5);
  doc.text('Firma / Sello de Caja', centro, y, { align: 'center' });

  y += 7;
  doc.text('Gracias por su pago puntual.', centro, y, { align: 'center' });
  y += 3.5;
  doc.text('Conserve este recibo.', centro, y, { align: 'center' });

  return doc;
}

/**
 * 3. Abre el recibo PDF (ticket 80mm) en una pestaña nueva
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
  doc.save(`Recibo_${recibo.numeroRecibo || 'pago'}.pdf`);
}

/**
 * 5. Descarga el Reporte Histórico completo de un cliente (Tamaño Carta)
 * Incluye: Lecturas, Fechas de Lectura, Pagos (fechas/recibos) y Ajustes (NC/ND).
 */
export function descargarReporteClientePDF(cliente, lecturas = [], pagos = [], ajustes = []) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });
  const margenX = 14;
  const anchoUtil = 188;
  const limitePagina = 258;
  let y = 14;

  const verificarSalto = (espacioNecesario = 12) => {
    if (y + espacioNecesario > limitePagina) {
      doc.addPage();
      y = 16;
    }
  };

  // Encabezado principal
  doc.setFillColor(15, 23, 42);
  doc.rect(margenX, y, anchoUtil, 20, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('REPORTE HISTÓRICO DE CLIENTE', margenX + 6, y + 8.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text('Control de Agua Potable — Lecturas, Pagos y Ajustes', margenX + 6, y + 14.5);

  doc.text(`Emitido: ${new Date().toLocaleDateString('es-NI')}`, margenX + anchoUtil - 6, y + 14.5, {
    align: 'right'
  });

  y += 26;

  // Datos del cliente
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.rect(margenX, y, anchoUtil, 20, 'FD');

  doc.setTextColor(30, 41, 59);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.text('Cliente:', margenX + 4, y + 6.5);
  doc.setFont('helvetica', 'normal');
  doc.text(cliente.nombre_completo || 'N/A', margenX + 22, y + 6.5);

  doc.setFont('helvetica', 'bold');
  doc.text('Contrato:', margenX + 122, y + 6.5);
  doc.setFont('helvetica', 'normal');
  doc.text(cliente.codigo_contrato || 'N/A', margenX + 142, y + 6.5);

  doc.setFont('helvetica', 'bold');
  doc.text('Dirección:', margenX + 4, y + 13);
  doc.setFont('helvetica', 'normal');
  doc.text((cliente.direccion || 'Sin dirección').slice(0, 52), margenX + 22, y + 13);

  doc.setFont('helvetica', 'bold');
  doc.text('Sector:', margenX + 122, y + 13);
  doc.setFont('helvetica', 'normal');
  doc.text(cliente.sector || 'N/A', margenX + 142, y + 13);

  y += 26;

  // Resumen financiero
  const totalFacturado = lecturas.reduce((acc, l) => acc + Number(l.monto_facturado || 0), 0);
  const totalPagado = pagos.reduce((acc, p) => acc + Number(p.monto_pagado || 0), 0);
  const totalCreditos = ajustes
    .filter((a) => a.tipo === 'CREDITO')
    .reduce((acc, a) => acc + Number(a.monto || 0), 0);
  const totalDebitos = ajustes
    .filter((a) => a.tipo === 'DEBITO')
    .reduce((acc, a) => acc + Number(a.monto || 0), 0);
  const saldoActual = Math.max(0, totalFacturado - totalPagado);

  doc.setFillColor(239, 246, 255);
  doc.setDrawColor(147, 197, 253);
  doc.rect(margenX, y, anchoUtil, 14, 'FD');

  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(30, 58, 138);
  doc.text(`Total Facturado: C$ ${totalFacturado.toFixed(2)}`, margenX + 4, y + 6);
  doc.text(`Total Pagado: C$ ${totalPagado.toFixed(2)}`, margenX + 62, y + 6);
  doc.text(`Saldo Actual: C$ ${saldoActual.toFixed(2)}`, margenX + 122, y + 6);

  doc.setFont('helvetica', 'normal');
  doc.text(`Créditos (NC): -C$ ${totalCreditos.toFixed(2)}`, margenX + 4, y + 11);
  doc.text(`Débitos (ND): +C$ ${totalDebitos.toFixed(2)}`, margenX + 62, y + 11);
  doc.text(`Total Lecturas: ${lecturas.length}`, margenX + 122, y + 11);

  y += 22;

  // --- SECCIÓN 1: HISTÓRICO DE LECTURAS ---
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('1. HISTÓRICO DE LECTURAS', margenX, y);
  y += 4;

  doc.setFillColor(226, 232, 240);
  doc.rect(margenX, y, anchoUtil, 7, 'F');
  doc.setFontSize(7.8);
  doc.text('Período', margenX + 2, y + 4.8);
  doc.text('Fecha Lect.', margenX + 26, y + 4.8);
  doc.text('Ant.', margenX + 54, y + 4.8);
  doc.text('Act.', margenX + 74, y + 4.8);
  doc.text('Consumo', margenX + 94, y + 4.8);
  doc.text('Facturado', margenX + 122, y + 4.8);
  doc.text('Estado', margenX + 156, y + 4.8);
  y += 11;

  doc.setFont('helvetica', 'normal');
  if (lecturas.length === 0) {
    doc.text('Sin lecturas registradas.', margenX + 2, y);
    y += 7;
  } else {
    lecturas.forEach((l) => {
      verificarSalto(7);
      doc.text(l.periodo || '', margenX + 2, y);
      doc.text(l.fecha_lectura || '', margenX + 26, y);
      doc.text(`${l.lectura_anterior ?? 0}`, margenX + 54, y);
      doc.text(`${l.lectura_actual ?? 0}`, margenX + 74, y);
      doc.text(`${l.consumo_m3 ?? 0} m³`, margenX + 94, y);
      doc.text(`C$ ${Number(l.monto_facturado || 0).toFixed(2)}`, margenX + 122, y);
      doc.text(l.estado_pago || '', margenX + 156, y);
      y += 5.5;
    });
  }

  y += 6;
  verificarSalto(20);

  // --- SECCIÓN 2: HISTÓRICO DE PAGOS ---
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('2. HISTÓRICO DE PAGOS', margenX, y);
  y += 4;

  doc.setFillColor(226, 232, 240);
  doc.rect(margenX, y, anchoUtil, 7, 'F');
  doc.setFontSize(7.8);
  doc.text('N° Recibo', margenX + 2, y + 4.8);
  doc.text('Fecha de Pago', margenX + 42, y + 4.8);
  doc.text('Período', margenX + 86, y + 4.8);
  doc.text('Método', margenX + 114, y + 4.8);
  doc.text('Monto Pagado', margenX + 152, y + 4.8);
  y += 11;

  doc.setFont('helvetica', 'normal');
  if (pagos.length === 0) {
    doc.text('Sin pagos registrados.', margenX + 2, y);
    y += 7;
  } else {
    pagos.forEach((p) => {
      verificarSalto(7);
      const fechaTxt = p.fecha_pago
        ? new Date(p.fecha_pago).toLocaleDateString('es-NI')
        : '';
      doc.text(p.numero_recibo || '', margenX + 2, y);
      doc.text(fechaTxt, margenX + 42, y);
      doc.text(p.lecturas?.periodo || '', margenX + 86, y);
      doc.text(p.metodo_pago || '', margenX + 114, y);
      doc.text(`C$ ${Number(p.monto_pagado || 0).toFixed(2)}`, margenX + 152, y);
      y += 5.5;
    });
  }

  y += 6;
  verificarSalto(20);

  // --- SECCIÓN 3: AJUSTES (NOTAS DE DÉBITO / CRÉDITO) ---
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('3. AJUSTES (NOTAS DE DÉBITO Y CRÉDITO)', margenX, y);
  y += 4;

  doc.setFillColor(226, 232, 240);
  doc.rect(margenX, y, anchoUtil, 7, 'F');
  doc.setFontSize(7.8);
  doc.text('N° Nota', margenX + 2, y + 4.8);
  doc.text('Fecha', margenX + 34, y + 4.8);
  doc.text('Tipo', margenX + 60, y + 4.8);
  doc.text('Monto', margenX + 86, y + 4.8);
  doc.text('Motivo', margenX + 114, y + 4.8);
  y += 11;

  doc.setFont('helvetica', 'normal');
  if (ajustes.length === 0) {
    doc.text('Sin notas de ajuste registradas.', margenX + 2, y);
  } else {
    ajustes.forEach((a) => {
      verificarSalto(7);
      const fechaAj = a.creado_en
        ? new Date(a.creado_en).toLocaleDateString('es-NI')
        : '';
      const signo = a.tipo === 'CREDITO' ? '-' : '+';
      doc.text(a.numero_nota || '', margenX + 2, y);
      doc.text(fechaAj, margenX + 34, y);
      doc.text(a.tipo || '', margenX + 60, y);
      doc.text(`${signo}C$ ${Number(a.monto || 0).toFixed(2)}`, margenX + 86, y);
      doc.text((a.motivo || '').slice(0, 42), margenX + 114, y);
      y += 5.5;
    });
  }

  doc.save(`Reporte_Historico_${cliente.codigo_contrato}.pdf`);
}
