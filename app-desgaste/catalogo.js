// Equipos y piezas de desgaste. Los modelos salen de la línea de productos publicada por el distribuidor Wheeler Cat (2024).
// `senales`: signos que piden cambio sin esperar la medida; las de GET siguen la guía de Caterpillar.
const PIEZAS = {
  punta: { n: 'Punta o diente de balde', dim: 'Largo de punta', como: 'De perfil, desde el borde trasero de la punta hasta el extremo.', senales: ['Gastada hasta perforarse por abajo', 'Grieta en la zona del encastre', 'El pasador se mueve al golpearlo suave'] },
  adaptador: { n: 'Adaptador', dim: 'Largo de nariz', como: 'De perfil y sin la punta, desde la base hasta el extremo de la nariz.', senales: ['Correa inferior gastada hasta la cavidad', 'Grieta en la soldadura', 'Cabeza de perno gastada hasta verse cuadrada'] },
  labio: { n: 'Protector de labio', dim: 'Espesor', como: 'De canto, en la zona más gastada.', senales: ['El orificio indicador de desgaste ya se ve', 'Suelto o con el retén dañado'] },
  cuchilla: { n: 'Cuchilla o segmento', dim: 'Altura de cuchilla', como: 'De frente, desde el centro de los pernos hasta el filo. Repite en el centro y en los extremos.', senales: ['Desgaste cerca de la vertedera o del borde base', 'Cabeza de perno gastada hasta verse cuadrada', 'Grieta o trozo faltante'] },
  cantonera: { n: 'Cantonera', dim: 'Altura en la esquina', como: 'De frente, desde el centro del perno inferior hasta la esquina gastada.', senales: ['Desgaste cerca de la vertedera (en motoniveladora, Caterpillar indica dejar 10 mm bajo ella)', 'Pernos sueltos o faltantes'] },
  ripper: { n: 'Punta de ripper', dim: 'Largo de punta', como: 'De perfil, desde el pasador hasta el extremo.', senales: ['Desgaste muy cerca del vástago', 'Protector del vástago gastado o faltante'] },
  garra: { n: 'Garra de zapata', dim: 'Altura de garra', como: 'De costado, desde la placa de la zapata hasta el borde de la garra. Limpia el barro antes.', senales: ['Zapata doblada o agrietada', 'Pernos sueltos o faltantes'] },
  eslabon: { n: 'Eslabón de cadena', dim: 'Altura de eslabón', como: 'De costado, desde la cara de la zapata hasta la pista del eslabón.', senales: ['El rodillo toca los resaltes de los pasadores', 'Eslabón agrietado'] },
  paso: { n: 'Paso de cadena', dim: 'Largo de 4 pasos', grow: true, como: 'Con la cadena tensa, entre centros de pasadores, contando 4 pasos. Esta medida crece con el desgaste: el límite es mayor que la medida nueva.', senales: ['Junta seca o con óxido alrededor del pasador', 'Cadena que salta en la rueda motriz'] },
  buje: { n: 'Buje o pasador', dim: 'Diámetro menor', como: 'De frente, en la sección más gastada.', senales: ['Grieta en el buje', 'Juego visible'] },
  rodillo: { n: 'Rodillo o rueda guía', dim: 'Diámetro de pista', como: 'De frente, el diámetro de la pista de rodadura.', senales: ['Fuga de aceite', 'No gira o tiene una zona plana'] },
  tolva: { n: 'Revestimiento de tolva o balde', dim: 'Espesor de plancha', como: 'Solo sirve en un borde a la vista. En el centro de la plancha usa ultrasonido.', senales: ['El orificio indicador de desgaste ya se ve', 'Plancha perforada o suelta'] },
  neumatico: { n: 'Neumático', dim: 'Altura de taco', como: 'De perfil en el hombro, desde el fondo de la ranura hasta la banda de rodado.', senales: ['Corte que deja ver cuerdas', 'Separación o abultamiento'] },
  broca: { n: 'Tricono o broca', dim: 'Diámetro', como: 'De frente a la cara de corte, el diámetro exterior.', senales: ['Insertos rotos o faltantes', 'Cono suelto o trabado'] },
  barra: { n: 'Barra de perforación', dim: 'Diámetro exterior', como: 'De costado, en la zona más delgada.', senales: ['Barra doblada', 'Hilo dañado'] },
  manto: { n: 'Manto o cóncavo de chancador', dim: 'Espesor', como: 'Con la pieza de canto y siempre a la misma altura. Instalada, el espesor no se ve en la foto.', senales: ['Grieta o trozo faltante', 'Revestimiento suelto'] },
  mandibula: { n: 'Placa de mandíbula', dim: 'Altura de corrugación', como: 'De perfil, arriba, al centro y abajo.', senales: ['Grieta o trozo faltante', 'Placa suelta'] },
  lifter: { n: 'Lifter de molino', dim: 'Altura de lifter', como: 'De perfil, desde la placa hasta la cara superior.', senales: ['Lifter quebrado', 'Pernos sueltos o con fuga'] },
  polin: { n: 'Polín', dim: 'Diámetro de tubo', como: 'De frente al extremo, el diámetro exterior.', senales: ['Tubo perforado', 'No gira o hace ruido'] },
  otra: { n: 'Otra pieza', dim: 'Medida', como: 'Mide la dimensión que define el cambio de la pieza.', senales: ['Grieta visible', 'Pieza suelta'] }
};
const w = (x, r) => `<circle cx="${x}" cy="${42 - r}" r="${r}"/><circle class="h" cx="${x}" cy="${42 - r}" r="${r * .4}"/>`;
const crawler = (x, l) => `<rect x="${x}" y="31" width="${l}" height="11" rx="5.5"/><path class="l" d="M${x + 6} 36.5h${l - 12}"/>`;
const EQUIPOS = {
  tractor: { n: 'Tractor de cadenas', m: ['D8', 'D9', 'D10', 'D11'], p: ['cuchilla', 'cantonera', 'ripper', 'garra', 'eslabon', 'paso', 'buje', 'rodillo'], i: crawler(18, 34) + '<path d="M22 30V20h10V9h13v11h5v10zM8 18q5 10 0 24h5V18zM12 32h8v4h-8zM52 24l9 2v13l-4-9-5-1z"/>' },
  hidraulica: { n: 'Pala hidráulica', m: ['6015', '6020B', '6030', '6040', '6060'], p: ['punta', 'adaptador', 'labio', 'garra', 'paso', 'rodillo', 'tolva'], i: crawler(30, 30) + '<path d="M32 29V14h12V9h14v20zM34 20 20 8l3-3 14 11zM19 8l5 2-7 20-5-2zM3 26h13l3 12H8z"/>' },
  cables: { n: 'Pala de cables', m: ['7295', '7395', '7495 HD', '7495 HF'], p: ['punta', 'adaptador', 'labio', 'garra', 'rodillo', 'tolva'], i: crawler(30, 30) + '<path d="M32 29V12h29v17zM36 27 13 4l3-2 24 22zM15 4h2v22h-2zM24 19l3 3-12 9-2-3zM6 25h12v12H9z"/>' },
  cargador: { n: 'Cargador de ruedas', m: ['986', '988', '988 XE', '990', '992', '993', '994', '995'], p: ['punta', 'adaptador', 'cuchilla', 'tolva', 'neumatico'], i: w(27, 9) + w(51, 9) + '<path d="M36 28V8h12v10h13v10H48zM34 20 15 32l-2-3 19-13zM2 28l14-3v14H6z"/>' },
  camion: { n: 'Camión minero', m: ['777', '785', '789', '793', '793F', '794 AC', '796 AC', '797F', '798 AC'], p: ['tolva', 'neumatico', 'buje'], i: w(18, 9) + w(48, 9) + '<path d="M24 7h38l-6 18H30zM4 20h9v-7h13l4 13h26v6H4z"/>' },
  moto: { n: 'Motoniveladora', m: ['14', '16', '18', '24'], p: ['cuchilla', 'cantonera', 'ripper', 'neumatico'], i: w(9, 7) + w(41, 7) + w(56, 7) + '<path d="M36 28V9h12v10h14v9zM6 24l30-8v4L10 28zM24 24l4 1-4 15-4-1z"/>' },
  ruedas: { n: 'Tractor de ruedas', m: ['814', '824', '834', '844', '854'], p: ['cuchilla', 'cantonera', 'neumatico'], i: w(24, 9) + w(50, 9) + '<path d="M32 28V8h12v10h17v10zM4 18q5 10 0 24h5V18zM8 31h10v4H8z"/>' },
  perforadora: { n: 'Perforadora', m: ['MD6200', 'MD6250', 'MD6310'], p: ['broca', 'barra', 'garra', 'paso'], i: crawler(16, 34) + '<path d="M12 28h48v-9H46v-6H34v9H12zM10 2h7v26h-7zM12.500 28h2v14h-2z"/>' },
  lhd: { n: 'Cargador subterráneo', m: ['R1300G', 'R1600H', 'R1700', 'R1700 XE', 'R2900G', 'R2900 XE', 'R3000H'], p: ['punta', 'cuchilla', 'tolva', 'neumatico'], i: w(24, 8) + w(50, 8) + '<path d="M18 30l4-9h14v-5h9v5h17v9zM2 27l15-4 3 8-5 8H6z"/>' },
  subte: { n: 'Camión subterráneo', m: ['AD30', 'AD45', 'AD63'], p: ['tolva', 'neumatico', 'buje'], i: w(14, 7) + w(48, 7) + '<path d="M3 32V19h7v-5h12v18zM25 17h38l-7 15H29z"/>' },
  planta: { n: 'Planta y otros', m: [], p: ['manto', 'mandibula', 'lifter', 'polin', 'otra'], i: '<path d="M10 6h44l-9 18H19zM25 26h14v7H25zM6 36h52v6H6z"/>' }
};
