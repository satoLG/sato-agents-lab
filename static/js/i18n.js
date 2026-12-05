// Home page language: Portuguese (the source text) or English. The language
// comes from the visitor's choice in settings, else from the browser. Strings
// are looked up by their Portuguese text, so untranslated text falls back to
// it, and server messages (progress, errors) translate with the same table.
const KEY='sato-home-lang';
export const LANGS=['pt','en'];
const EN={
 // page and composer
 'Converse com o Sato Agent':'Chat with Sato Agent',
 'Pergunte algo…':'Ask something…',
 'Sua mensagem para Sato Agent. Digite / para ver os comandos.':'Your message to Sato Agent. Type / to see the commands.',
 'Enviar mensagem':'Send message',
 'Abrir histórico da conversa':'Open conversation history',
 'Fechar histórico da conversa':'Close conversation history',
 'Histórico':'History',
 'Configurações':'Settings',
 'Fechar configurações':'Close settings',
 'Explorar cenário':'Explore the scene',
 'Ler o livro':'Read the book',
 'Fechar':'Close',
 'Tiro ao alvo':'Archery',
 'Pontos':'Score',
 'Tempo':'Time',
 'Sequência':'Streak',
 'Mire e segure para puxar a flecha · solte para atirar':'Aim and hold to draw the arrow · release to shoot',
 'Arraste para trás e solte para atirar':'Drag back and let go to shoot',
 'Sair do jogo':'Leave the game',
 'Jogar tiro ao alvo':'Play archery',
 'Teste de combate':'Combat test',
 'Código-Fonte':'Source Code',
 'Setas e Enter para escolher · ou clique numa opção':'Arrows and Enter to choose · or click an option',
 'Toque numa opção para escolher':'Tap an option to choose',
 'Finais descobertos: {found}/8':'Endings found: {found}/8',
 'Ranking: {found}/8 finais · {rank}º lugar':'Ranking: {found}/8 endings · #{rank}',
 'Às 3h da manhã, o livro do quarto começa a brilhar e liga um computador de 8 bits. Cada escolha muda a história, que tem 8 finais, bons e ruins. O ranking conta quantos finais diferentes você descobriu.':'At 3 AM, the book in the room starts to glow and turns on an 8-bit computer. Every choice changes the story, which has 8 endings, good and bad. The ranking counts how many different endings you found.',
 'Teclado: setas para escolher e Enter para confirmar (ou 1 e 2).':'Keyboard: arrows to choose and Enter to confirm (or 1 and 2).',
 'Mouse e toque: clique ou toque numa opção. Enter ou um toque na tela adianta o texto.':'Mouse and touch: click or tap an option. Enter or a tap on the screen skips the text.',
 'Entrar no teste de combate':'Start the combat test',
 'Vida':'Health',
 'Onda':'Wave',
 'Combo':'Combo',
 'Esquivar':'Dodge',
 'Atacar':'Attack',
 'WASD para andar · J ou clique para atacar · Shift ou K para esquivar':'WASD to move · J or click to attack · Shift or K to dodge',
 'Arraste à esquerda para andar · botões à direita para atacar e esquivar':'Drag on the left to move · buttons on the right attack and dodge',
 'Robôs de teste chegam em ondas, cada vez mais numerosos e rápidos. O braço vira espada: encadeie golpes e esquive quando os olhos vermelhos acenderem. A partida acaba quando sua vida zera.':'Test robots arrive in waves, more and faster each time. Your arm turns into a sword: chain strikes and dodge when the red eyes flare. The round ends when your health runs out.',
 'Teclado: WASD ou setas para andar, J ou clique para atacar, Shift ou K para esquivar.':'Keyboard: WASD or arrows to move, J or click to attack, Shift or K to dodge.',
 'Toque: arraste à esquerda para andar e use os botões à direita.':'Touch: drag on the left to move and use the buttons on the right.',
 'Onda {n}':'Wave {n}',
 'Onda {n} concluída':'Wave {n} cleared',
 'Fim do teste':'Test over',
 'pontos':'points',
 'Acerte os alvos que surgem atrás das moitas e das árvores em 60 segundos. Centro, alvos em movimento e acertos seguidos valem mais.':'Hit the targets that pop up behind bushes and trees in 60 seconds. The centre, moving targets and hits in a row score more.',
 'Mouse: mire e segure o botão para puxar, solte para atirar.':'Mouse: aim, hold the button to draw, release to shoot.',
 'Teclado: setas para mirar, segure e solte o Espaço.':'Keyboard: arrows to aim, hold and release Space.',
 'Toque: arraste para trás, como um estilingue, e solte.':'Touch: drag back like a slingshot and let go.',
 'Seu nome no ranking':'Your name on the leaderboard',
 'Jogar':'Play',
 'Jogar de novo':'Play again',
 'Ranking':'Leaderboard',
 'Ninguém jogou ainda. Seja o primeiro!':'Nobody has played yet. Be the first!',
 'Ranking indisponível agora.':'Leaderboard unavailable right now.',
 'Use de 3 a 16 letras ou números.':'Use 3 to 16 letters or numbers.',
 'Preparando…':'Getting ready…',
 'Não deu para começar agora.':'Could not start right now.',
 'Sua pontuação não entrou no ranking (servidor indisponível).':'Your score was not ranked (server unavailable).',
 'Seu recorde continua {best}. Posição no ranking: {rank}º.':'Your record is still {best}. Leaderboard position: #{rank}.',
 'Novo recorde! Posição no ranking: {rank}º.':'New record! Leaderboard position: #{rank}.',
 'Parar exploração':'Stop exploring',
 'Mostrar últimas mensagens':'Show latest messages',
 'Cumprimentar o robô':'Greet the robot',
 'WASD ou setas · arraste para girar · Esc para sair':'WASD or arrows · drag to turn · Esc to leave',
 'Sugestões para começar':'Suggestions to start',
 'Comandos':'Commands',
 'Entre para conversar com Sato Agent':'Sign in to chat with Sato Agent',
 'Senha do chat':'Chat password',
 'Entrar no chat':'Sign in to the chat',
 'Entrar':'Sign in',
 'O robô precisa de WebGL 2 para aparecer. Você pode continuar conversando abaixo.':'The robot needs WebGL 2 to appear. You can keep chatting below.',
 'Ative JavaScript para conversar com o Sato Agent.':'Turn on JavaScript to chat with Sato Agent.',
 'Você':'You','VOCÊ':'YOU','SATO AGENT':'SATO AGENT',
 'Ver mais':'See more','Ver menos':'See less',
 'Copiar pergunta':'Copy question','Copiar resposta':'Copy answer','Copiar mensagem':'Copy message',
 'Mensagem copiada':'Message copied','Não foi possível copiar. Tente novamente':'Could not copy. Try again',
 // history
 'Histórico da conversa':'Conversation history',
 'Fechar histórico':'Close history',
 'Conversas':'Conversations',
 'Seu histórico com Sato Agent':'Your history with Sato Agent',
 'Nova conversa':'New conversation',
 'Nova conversa.':'New conversation.',
 'Lista de sessões':'All conversations',
 'Sessões de conversa':'Conversations',
 'Carregar mensagens anteriores':'Load earlier messages',
 'Ir para a mensagem mais recente':'Go to the latest message',
 'Sua conversa aparece aqui.':'Your conversation shows up here.',
 'Nenhuma conversa ainda. Comece uma nova.':'No conversations yet. Start a new one.',
 'Entre para acessar suas conversas.':'Sign in to see your conversations.',
 '{n} mensagem':'{n} message','{n} mensagens':'{n} messages','Respondendo…':'Answering…',
 // settings
 'Cenário':'Scene','Padrão':'Default','Laboratório':'Lab','Floresta':'Forest',
 'Cor do chat':'Chat color','Azul':'Blue','Verde':'Green','Violeta':'Violet','Âmbar':'Amber',
 'Som do robô':'Robot sound','Ativar som do robô':'Turn on robot sound','Silenciar robô':'Mute robot',
 'Idioma':'Language',
 'Carregando cenário…':'Loading scene…','O cenário precisa de WebGL 2.':'The scene needs WebGL 2.',
 // loading
 'Carregando robô…':'Loading robot…','Montando o robô…':'Assembling the robot…','Acendendo as luzes…':'Turning on the lights…',
 'Preparando cenário…':'Preparing the scene…','Pronto!':'Ready!','Carregando…':'Loading…',
 // status
 'Chat conectado.':'Chat connected.','Carregando conversa…':'Loading conversation…','Enviando sua mensagem…':'Sending your message…',
 'Sato Agent ainda não está disponível para conversar.':'Sato Agent is not available to chat yet.',
 'Recarregue a página para conversar.':'Reload the page to chat.',
 'Entre novamente para continuar.':'Sign in again to continue.',
 'Entre novamente para enviar sua mensagem.':'Sign in again to send your message.',
 'Reconectando. Suas mensagens continuam salvas.':'Reconnecting. Your messages are still saved.',
 'Não consegui conectar ao chat. Tente novamente.':"I couldn't connect to the chat. Try again.",
 'Não consegui conectar ao chat. Recarregue para tentar novamente.':"I couldn't connect to the chat. Reload to try again.",
 'Não consegui conversar com Sato Agent agora.':"I couldn't talk to Sato Agent right now.",
 'Não consegui responder. Tente novamente.':"I couldn't answer. Try again.",
 'Não consegui responder. Tente enviar novamente.':"I couldn't answer. Try sending it again.",
 // server progress and errors
 'Mensagem recebida. Preparando sua resposta.':'Message received. Preparing your answer.',
 'Conhecendo melhor a sua pergunta.':'Getting to know your question.',
 'Pensando em uma forma de imitar isso…':'Thinking of a way to imitate that…',
 'Combinando expressão e movimentos…':'Combining expression and moves…',
 'Preparando sua resposta.':'Preparing your answer.',
 'Resposta pronta.':'Answer ready.','Resposta concluída.':'Answer complete.','Nova tentativa agendada.':'Another try is scheduled.',
 'Sato Agent está preparando sua resposta.':'Sato Agent is preparing your answer.',
 'Chat indisponível no momento.':'Chat unavailable right now.',
 'Sessão expirada; recarregue a página.':'Session expired; reload the page.',
 'Sessão inválida; recarregue a página.':'Invalid session; reload the page.',
 'Pergunta muito grande.':'Question too long.',
 'Envie uma mensagem de até 4000 caracteres.':'Send a message of up to 4000 characters.',
 'Conversa ou mensagem inválida.':'Invalid conversation or message.',
 'Conversa não encontrada.':'Conversation not found.',
 'Fila cheia. Tente novamente em alguns minutos.':'The queue is full. Try again in a few minutes.',
 // thinking
 'Organizando as ideias':'Organizing my thoughts','Analisando sua pergunta':'Looking at your question','Conectando as informações':'Connecting the facts',
 'Preparando uma resposta':'Preparing an answer','Pensando em como explicar':'Thinking how to explain','Deixa eu pensar':'Let me think',
 // robot
 'Oi! Que bom te ver por aqui.':'Hi! Great to see you here.',
 'Bip-bip! Acho que você achou meu botão de cócegas.':'Beep-beep! I think you found my tickle button.',
 'Um passinho de robô pra alegrar o dia!':'A little robot dance to brighten the day!',
 'Hehe… agora fiquei tímido.':"Hehe… now I'm shy.",
 'Pronto, parei a imitação.':'Done, I stopped the imitation.',
 'Não há uma imitação em andamento.':'There is no imitation going on.',
 'Não consegui mostrar essa imitação agora.':"I couldn't show that imitation right now.",
 'Não consegui mostrar a imitação agora. Tente novamente quando o robô estiver visível.':"I couldn't show the imitation right now. Try again when the robot is visible.",
 'Só um instante, estou terminando meu movimento. Tente de novo já já!':"Just a moment, I'm finishing my move. Try again in a bit!",
 'Não consegui interpretar os movimentos dessa imitação.':"I couldn't read the moves of that imitation.",
 'Me diga o que você quer que eu imite. Que tal um coelho?':'Tell me what you want me to imitate. How about a rabbit?',
 'Vou representar {label} com meu visor e meus braços.':"I'll act out {label} with my visor and my arms.",
 // suggestions and commands
 'Quem é Sato?':'Who is Sato?','No que ele tem trabalhado?':'What has he been working on?','Imite um coelho':'Imitate a rabbit',
 'Léo Sato é desenvolvedor de software. Conheça sua trajetória no portfólio: https://leosato.dev.br.':'Léo Sato is a software developer. Get to know his path in the portfolio: https://leosato.dev.br.',
 'Conheça os trabalhos do Léo no GitHub: https://github.com/satoLG.':"See Léo's work on GitHub: https://github.com/satoLG.",
 'algo':'something',
 'O robô imita algo com o visor e os braços':'The robot imitates something with its visor and arms',
 'Para a imitação em andamento':'Stops the current imitation',
 'Começa uma conversa nova':'Starts a new conversation',
 'Abre suas conversas anteriores':'Opens your earlier conversations',
 // dialogue and markdown
 'Resposta do robô':"Robot's answer",'Sua fala':'You said',
 'Resposta com tabela. Abra para ver os detalhes.':'Answer with a table. Open it to see the details.',
 'Abra para ver a resposta completa.':'Open it to see the full answer.',
};

function detect(){
 try{const saved=localStorage.getItem(KEY);if(LANGS.includes(saved))return saved;}catch{}
 const browser=[...(navigator.languages||[]),navigator.language].filter(Boolean).map(value=>value.toLowerCase());
 const first=browser.find(value=>/^(pt|en)\b/.test(value));
 return first?.startsWith('en')||(!first&&browser.length)?'en':'pt';
}
let lang=detect();
export function getLang(){return lang;}
export function locale(){return lang==='en'?'en-US':'pt-BR';}
export function t(text,vars){
 let value=lang==='en'&&typeof text==='string'?EN[text]??text:text;
 if(vars)for(const [name,replacement] of Object.entries(vars))value=value.replaceAll(`{${name}}`,replacement);
 return value;
}
// Elements marked with data-i18n (text) or data-i18n-attr="aria-label,title,…"
// keep their Portuguese source in data attributes and switch both ways.
export function applyI18n(root=document){
 document.documentElement.lang=lang==='en'?'en':'pt-BR';
 for(const el of root.querySelectorAll('[data-i18n]')){el.dataset.i18n||=el.textContent.trim();el.textContent=t(el.dataset.i18n);}
 for(const el of root.querySelectorAll('[data-i18n-attr]'))for(const name of el.dataset.i18nAttr.split(',')){
  const key=`i18n${name.replace(/(^|-)(\w)/g,(_,__,c)=>c.toUpperCase())}`;
  if(!(key in el.dataset)&&el.hasAttribute(name))el.dataset[key]=el.getAttribute(name);
  if(key in el.dataset)el.setAttribute(name,t(el.dataset[key]));
 }
}
export function setLang(value){
 if(!LANGS.includes(value)||value===lang)return false;lang=value;
 try{localStorage.setItem(KEY,value);}catch{}
 applyI18n();dispatchEvent(new CustomEvent('sato-langchange',{detail:value}));return true;
}
