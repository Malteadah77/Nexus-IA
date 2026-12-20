export function buildFutText({ procedure, user, justificacion, empresa, representante, ruc }) {
  if (!procedure) return '';
  const email = user.email || user.correo || '';
  const codigo = user.codigo || user.codigo_estudiante || '';
  const creditos = Number(user.creditos_aprobados ?? 0);

  let justif = (justificacion || procedure.fundamentacion_ejemplo || '').trim();
  if (procedure.requiere_empresa && empresa) {
    const rucLine = ruc ? ` (RUC N.° ${ruc})` : '';
    justif += `\nPara tal efecto, informo que realizaré mis prácticas en la entidad: "${empresa}"${rucLine}, bajo la supervisión de: "${representante}", declarando contar con ${creditos} créditos aprobados conforme al Art. 15 del Reglamento de PPP.`;
  }

  return `SOLICITO: ${procedure.nombre.toUpperCase()}

${procedure.autoridad.toUpperCase()}

Yo, ${(user.nombres || '').toUpperCase()} ${(user.apellidos || '').toUpperCase()}, identificado(a) con Código de Matrícula N.° ${codigo}, DNI N.° ${user.dni || '73458921'}, con correo institucional ${email}, estudiante regular perteneciente al ${(user.ciclo || '').toUpperCase()} de la Escuela Profesional de Ingeniería Agroindustrial, adscrita a la Facultad de Ingeniería de la Universidad Nacional del Santa; ante usted con el debido respeto me presento y expongo:

Que, al amparo del Procedimiento N.° ${procedure.num} del Texto Único de Procedimientos Administrativos (TUPA) vigente y la normativa institucional aplicable, recurro a su digno despacho para solicitar formalmente: ${procedure.nombre}.

${justif}

POR LO TANTO:
A usted solicito acceder a mi petición por ser de estricta justicia académica y administrativa.

Nuevo Chimbote, ${new Date().toLocaleDateString('es-PE', { day: 'numeric', month: 'long', year: 'numeric' })}.


________________________________________
${user.nombres} ${user.apellidos}
Código: ${codigo}
DNI: ${user.dni || '73458921'}
Firma del Solicitante

DOCUMENTOS ADJUNTOS CONFORME AL TUPA 2022:
${procedure.reqs.split(';').map((r, i) => `${i + 1}. ${r.trim()}`).join('\n')}`;
}

export function buildFutPdfPayload({ expId, procedure, user, justificacion, empresa, representante, ruc }) {
  const email = user.email || user.correo || '';
  const codigo = user.codigo || user.codigo_estudiante || '';
  const creditos = Number(user.creditos_aprobados ?? 0);

  return {
    expediente_id: expId,
    autoridad_destinatario: procedure.autoridad,
    nombres_apellidos: `${user.nombres} ${user.apellidos}`,
    codigo_matricula: codigo,
    dni: user.dni || '73458921',
    correo_institucional: email,
    ciclo: user.ciclo,
    telefono: user.telefono || '943456789',
    direccion: user.direccion || 'Nuevo Chimbote, Áncash',
    tupa_procedimiento_num: procedure.num,
    tramite_nombre: procedure.nombre,
    tasa_tupa: procedure.costo,
    plazo_resolucion: procedure.dias,
    empresa_receptora: procedure.requiere_empresa ? empresa : null,
    representante_empresa: procedure.requiere_empresa ? representante : null,
    ruc_empresa: procedure.requiere_empresa ? (ruc || null) : null,
    creditos_aprobados: creditos,
    fundamentacion: justificacion,
    requisitos_adjuntos: procedure.reqs.split(';').map(r => r.trim())
  };
}
