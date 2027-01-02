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
 'oi':'hey',
 'Oi, sou o agente representante do Leonardo Sato, pode perguntar o que quiser.':"Hey, I'm Leonardo Sato's representative agent, ask me anything.",
 'Sua mensagem para Sato Agent. Digite / para ver os comandos.':'Your message to Sato Agent. Type / to see the commands.',
 'Enviar mensagem':'Send message',
 'Abrir histórico da conversa':'Open conversation history',
 'Fechar histórico da conversa':'Close conversation history',
 'Histórico':'History',
 'Configurações':'Settings',
 'Fechar configurações':'Close settings',
 'Explorar cenário':'Explore the scene',
 'Ler o livro':'Read the book',
 'Ligar o computador':'Turn on the computer',
 'Fechar':'Close',
 'Tiro ao alvo':'Archery',
 'Pontos':'Score',
 'Tempo':'Time',
 'Sequência':'Streak',
 'Segure onde quer acertar · solte para atirar':'Hold where you want to hit · let go to shoot',
 'Toque e segure onde quer acertar · solte para atirar':'Touch and hold where you want to hit · let go to shoot',
 'Sair do jogo':'Leave the game',
 'Jogar tiro ao alvo':'Play archery',
 'Teste de combate':'Combat test',
 'Código-Fonte':'Source Code',
 'Botão vermelho ou azul para escolher · ou setas e Enter':'Red or blue button to choose · or arrows and Enter',
 'Toque no botão vermelho ou azul para escolher':'Tap the red or blue button to choose',
 'Finais descobertos: {found}/8':'Endings found: {found}/8',
 'Pontuação: {score}':'Score: {score}',
 'Ranking: {found}/8 finais · {rank}º lugar':'Ranking: {found}/8 endings · #{rank}',
 'Às 3h da manhã, o computador velho liga sozinho. Nem toda escolha é sua.':'At 3 a.m., the old computer turns itself on. Not every choice is yours.',
 'Entrar no teste de combate':'Start the combat test',
 'Vida':'Health',
 'Onda':'Wave',
 'Combo':'Combo',
 'Esquivar':'Dodge',
 'Atacar':'Attack',
 'WASD para andar · J ou clique para atacar, segure para girar · Shift ou K para esquivar':'WASD to move · J or click to attack, hold to spin · Shift or K to dodge',
 'Arraste à esquerda para andar · arraste a espada para mirar, segure para girar':'Drag on the left to move · drag the sword to aim, hold to spin',
 'Algo acordou no laboratório. Seu braço vira espada. Quanto tempo você aguenta?':'Something woke up in the lab. Your arm becomes a sword. How long can you last?',
 'Onda {n}':'Wave {n}',
 'Onda {n} concluída':'Wave {n} cleared',
 'Fim do teste':'Test over',
 'pontos':'points',
 'Alvos se escondem entre as árvores. Sessenta segundos, uma flecha de cada vez.':'Targets hide among the trees. Sixty seconds, one arrow at a time.',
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
 'WASD · Espaço pula · Shift dash · J ataca · C mergulha':'WASD · Space jumps · Shift dashes · J attacks · C dives',
 'Pular':'Jump','Dash':'Dash',
 'Sugestões':'Suggestions','Recolher botões':'Hide buttons','Mostrar botões':'Show buttons',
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
 'Cenário':'Scene','Desenhos':'Doodles','Padrão':'Default','Casa':'House','Laboratório':'Lab','Floresta':'Forest',
 'Cor do chat':'Chat color','Azul':'Blue','Verde':'Green','Vermelho':'Red','Âmbar':'Amber',
 'Som':'Sound','Geral':'Master','Efeitos':'Effects','Ambiente':'Ambience','Silenciar som':'Mute sound','Ativar som':'Turn on sound',
 'Silenciar efeitos':'Mute effects','Ativar efeitos':'Turn on effects','Silenciar ambiente':'Mute ambience','Ativar ambiente':'Turn on ambience',
 'Idioma':'Language','Alternar tema':'Toggle theme',
 'Carregando cenário…':'Loading scene…','O cenário precisa de WebGL 2.':'The scene needs WebGL 2.',
 // loading
 'Carregando robô…':'Loading robot…','Montando o robô…':'Assembling the robot…','Acendendo as luzes…':'Turning on the lights…','Pintando a campina…':'Painting the meadow…',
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
 'algo':'something',
 'O robô imita algo com o visor e os braços':'The robot imitates something with its visor and arms',
 'Para a imitação em andamento':'Stops the current imitation',
 'Começa uma conversa nova':'Starts a new conversation',
 'Abre suas conversas anteriores':'Opens your earlier conversations',
 // dialogue and markdown
 'Resposta do robô':"Robot's answer",'Sua fala':'You said',
 'Resposta com tabela. Abra para ver os detalhes.':'Answer with a table. Open it to see the details.',
 'Abra para ver a resposta completa.':'Open it to see the full answer.',
 // talking in the scene, volleyball and the passage
 'Oi! Nunca vi você por aqui.':"Hi! I've never seen you around here.",
 'Quer jogar vôlei comigo?':'Want to play volleyball with me?',
 'Você voltou! Quer jogar vôlei?':"You're back! Want to play volleyball?",
 'Bora!':"Let's go!",
 'Agora não':'Not now',
 'Eba! Lá vai!':'Yay! Here it comes!',
 'É só não deixar a bola cair. Rebate ela pra cá!':"Just don't let the ball drop. Hit it back to me!",
 'Tá bom! Vou ficar treinando aqui.':"Okay! I'll keep practicing here.",
 'Uau, {n}! É o nosso recorde!':"Wow, {n}! That's our best!",
 'Caiu! Foram {n} seguidas.':'It fell! That was {n} in a row.',
 'Ih, caiu!':'Oops, it fell!',
 'Mais uma?':'One more?',
 'Mais uma!':'One more!',
 'Agora chega':'Enough for today',
 'Opa! De novo, de novo!':'Oops! Again, again!',
 'Quase! Mais uma!':'So close! One more!',
 'Ih, caiu! Lá vai outra!':'Oops, it fell! Here comes another!',
 '{n} seguidas! Isso!':'{n} in a row! Yes!',
 'Foi divertido! Volta depois, tá?':'That was fun! Come back later, okay?',
 'Tem certeza que deseja voltar?':'Are you sure you want to go back?',
 'Sim':'Yes',
 'Não':'No',
 'rebatida':'hit',
 'rebatidas':'hits',
 'recorde {n}':'best {n}',
 'novo recorde!':'new best!',
 'Sair do vôlei':'Leave volleyball',
 'Novo recorde: {n}':'New best: {n}',
 'A bola caiu. Seguidas: {n}. Recorde: {best}':'The ball fell. In a row: {n}. Best: {best}',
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
