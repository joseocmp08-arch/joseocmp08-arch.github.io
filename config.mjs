// Precio del programa: 297 USD. Canal al que se manda a quien no puede agendar, para que siga aprendiendo.
export const CANAL = 'https://www.youtube.com/@Joeeditor.oficial';
// VSL: pon el archivo en public/ (por ejemplo public/vsl.mp4, horizontal, MP4 H.264) y escribe aquí su ruta: '/vsl.mp4'. Vacío = «El video se publica muy pronto».
export const VSL = '/vsl.mp4';

// Preguntas del filtro. El teléfono y el correo van siempre primero y no se configuran aquí. Después de las preguntas, el calendario.
// En `label`, la palabra entre asteriscos sale destacada: '¿Qué te *frena?*'
// low: true  → puede agendar, pero sale con encaje «Bajo» en el panel.
// stop: true → no puede agendar. Queda como «Descartado» con el motivo.
// Se usan hasta que se editan desde el panel (pestaña Preguntas). No cambies los `id` ni los `v` cuando ya haya contactos guardados.
export const QUESTIONS = [
  { id: 'nombre', label: '¿Cómo te *llamas?*', short: 'Nombre', type: 'text' },
  { id: 'edad', label: '¿Cuántos años *tienes?*', short: 'Edad', options: [
    { v: 'menor', t: 'Menos de 18' },
    { v: '18-24', t: 'De 18 a 24' },
    { v: '25-34', t: 'De 25 a 34' },
    { v: '35+', t: '35 o más' } ] },
  { id: 'ocupacion', label: '¿A qué te dedicas *ahora?*', short: 'Ocupación', options: [
    { v: 'trabajo', t: 'Tengo trabajo' },
    { v: 'negocio', t: 'Soy freelance o tengo un negocio' },
    { v: 'universidad', t: 'Estudio en la universidad o una formación' },
    { v: 'secundaria', t: 'Estudio secundaria o bachillerato', low: true },
    { v: 'paro', t: 'Ahora mismo no trabajo', low: true } ] },
  { id: 'nivel', label: '¿En qué punto estás con la *edición?*', short: 'Nivel', options: [
    { v: 'cero', t: 'Empiezo de cero' },
    { v: 'hobby', t: 'Edito, pero nunca he cobrado' },
    { v: 'cobrado', t: 'Ya me han pagado por editar' },
    { v: 'vive', t: 'Vivo de esto y quiero crecer' } ] },
  { id: 'freno', label: '¿Qué es lo que más te *frena?*', short: 'Freno', options: [
    { v: 'clientes', t: 'No consigo clientes' },
    { v: 'precio', t: 'Cobro muy poco' },
    { v: 'tecnica', t: 'Me falta técnica' },
    { v: 'tiempo', t: 'No tengo tiempo' } ] },
  { id: 'cuando', label: '¿Cuándo quieres dar el *paso?*', short: 'Cuándo', options: [
    { v: 'ya', t: 'Ya mismo' },
    { v: 'mes', t: 'En el próximo mes' },
    { v: 'luego', t: 'Más adelante' },
    { v: 'curioso', t: 'Solo estoy mirando', low: true } ] },
  { id: 'inversion', label: 'El programa es 1 a 1 y es de pago. ¿Cuánto podrías *invertir* para empezar?', short: 'Inversión', options: [
    { v: 'menos-300', t: 'Menos de 300 USD', stop: true },
    { v: '300', t: '300 USD o más' },
    { v: '600', t: 'Más de 600 USD' } ] },
  { id: 'fondos', label: '¿De dónde saldría ese *dinero?*', short: 'Fondos', options: [
    { v: 'ahorros', t: 'Ya lo tengo ahorrado' },
    { v: 'ingresos', t: 'De mi sueldo o de mis clientes' },
    { v: 'familia', t: 'Me lo pagaría mi familia u otra persona', low: true },
    { v: 'conseguir', t: 'Todavía tendría que conseguirlo', stop: true } ] },
];

export const TAGS = ['Nuevo', 'Contactado', 'En conversación', 'Follow-up', 'Agendado', 'Cliente', 'Descartado'];

// Casos de éxito: los videos están en public/casos (nombre.mp4 y nombre.jpg de portada). Para añadir o quitar, edita esta lista y vuelve a publicar.
// En `quote`, lo que va entre asteriscos sale en rojo.
export const CASES = [
  { file: 'gina', title: 'Gina Paola, 4 meses en la comunidad', quote: 'Ya conseguí mis *primeros 2 clientes* y 500$' },
  { file: 'juanjose', title: 'Juan José, 2 meses en la comunidad', quote: 'Me ha ayudado mucho a progresar en mis ediciones. Aparte *ha despegado mucho mi marca*' },
  { file: 'lucas', title: 'Lucas Marquez, 1 mes en la comunidad', quote: 'Me gusta mucho que no se trate solamente de aprender a editar, sino también de entender *cómo conseguir clientes*' },
];

// Contraseña del panel. Aquí solo va su huella (sal:scrypt): de ella no se puede sacar la contraseña.
// Si existe ADMIN_PASSWORD en Vercel, manda esa y esta huella no se usa.
export const CLAVE_PANEL = '0187771494cd1f05caf34116665f3bf8:a74901abd3f9e6eec174003a8e3c595e3dd9f5ace8bb28f36a5406f88e9a6679';
