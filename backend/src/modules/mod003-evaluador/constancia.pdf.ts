/**
 * MOD-003 · Evaluador — PDF de la constancia (SCRUM-37). Se genera al vuelo
 * con los datos guardados en CONSTANCIA: no se almacena ningún archivo, así
 * que siempre sale igual y no hay PDF huérfano que proteger en disco.
 */
import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';

export interface DatosPdfConstancia {
  folio: string;
  fecha_emision: Date;
  alumno_nombre: string;
  matricula: string;
  creditos_acumulados: number;
  talleres: { actividad: string; periodo: string }[];
  firma_nombre: string;
  firma_cargo: string;
  url_verificacion: string;
}

const AZUL = '#1E3A8A';
const GRIS = '#475569';

export const generarPdfConstancia = async (d: DatosPdfConstancia): Promise<Buffer> => {
  const qr = await QRCode.toBuffer(d.url_verificacion, { margin: 1, width: 240, errorCorrectionLevel: 'M' });
  const doc = new PDFDocument({
    size: 'LETTER',
    margins: { top: 60, bottom: 60, left: 70, right: 70 },
    info: { Title: `Constancia ${d.folio}`, Author: 'SIAE · Instituto Tecnológico de Pachuca' },
  });

  const partes: Buffer[] = [];
  doc.on('data', (c: Buffer) => partes.push(c));
  const terminado = new Promise<Buffer>((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(partes)));
    doc.on('error', reject);
  });

  const ancho = doc.page.width - 140;
  const fecha = d.fecha_emision.toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' });

  doc.fillColor(AZUL).font('Helvetica-Bold').fontSize(11).text('TECNOLÓGICO NACIONAL DE MÉXICO', { align: 'center' });
  doc.fontSize(13).text('Instituto Tecnológico de Pachuca', { align: 'center' });
  doc.fillColor(GRIS).font('Helvetica').fontSize(10).text('Departamento de Actividades Extraescolares', { align: 'center' });
  doc.moveDown(0.6);
  doc.moveTo(70, doc.y).lineTo(70 + ancho, doc.y).strokeColor(AZUL).lineWidth(1.5).stroke();

  doc.moveDown(0.8);
  doc.fillColor(GRIS).fontSize(10).text(`Folio: ${d.folio}`, { align: 'right' });
  doc.text(`Pachuca de Soto, Hidalgo, a ${fecha}`, { align: 'right' });

  doc.moveDown(2);
  doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(16).text('CONSTANCIA DE CRÉDITOS COMPLEMENTARIOS', { align: 'center' });

  doc.moveDown(1.5);
  doc.font('Helvetica').fontSize(11.5).fillColor('#0F172A');
  doc.text('Se hace constar que ', { continued: true, lineGap: 3 });
  doc.font('Helvetica-Bold').text(d.alumno_nombre, { continued: true });
  doc.font('Helvetica').text(', con número de control ', { continued: true });
  doc.font('Helvetica-Bold').text(d.matricula, { continued: true });
  doc.font('Helvetica').text(
    `, acreditó ${d.creditos_acumulados} actividad${d.creditos_acumulados === 1 ? '' : 'es'} extraescolar${
      d.creditos_acumulados === 1 ? '' : 'es'
    }, cumpliendo con el requisito de créditos complementarios del Departamento de Actividades Extraescolares:`,
  );

  doc.moveDown(1);
  for (const t of d.talleres) {
    doc.font('Helvetica-Bold').fontSize(11).text(`•  ${t.actividad}`, { continued: true, indent: 20 });
    doc.font('Helvetica').fillColor(GRIS).text(`  —  ${t.periodo}`).fillColor('#0F172A');
  }

  doc.moveDown(1);
  doc.font('Helvetica').fontSize(11.5).text(
    'Se extiende la presente a solicitud del interesado para los fines legales que a éste convengan.',
    { align: 'justify' },
  );

  // Firma
  const yFirma = Math.max(doc.y + 70, 520);
  doc.moveTo(70 + ancho / 2 - 120, yFirma).lineTo(70 + ancho / 2 + 120, yFirma).strokeColor('#0F172A').lineWidth(0.8).stroke();
  doc.font('Helvetica-Bold').fontSize(11).text(d.firma_nombre, 70, yFirma + 6, { width: ancho, align: 'center' });
  doc.font('Helvetica').fontSize(10).fillColor(GRIS).text(d.firma_cargo, { width: ancho, align: 'center' });

  // QR de verificación (RN-005)
  const yQr = doc.page.height - 60 - 110;
  doc.image(qr, 70, yQr, { width: 95 });
  doc.fontSize(8.5).fillColor(GRIS).text(
    'Verifica la autenticidad de esta constancia escaneando el código QR o abriendo:',
    175,
    yQr + 20,
    { width: ancho - 105 },
  );
  doc.fillColor(AZUL).text(d.url_verificacion, { width: ancho - 105, link: d.url_verificacion, underline: true });

  doc.end();
  return terminado;
};
