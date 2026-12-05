// "Código-Fonte", the story inside the glowing book (ADR 0024). Pure data, no
// DOM: game-story.js draws it on the 8-bit screen and the unit tests walk the
// graph. Every node has a scene to draw, where the little robot walks to, a
// text in both languages and either two choices, a `next` node (the player
// presses Enter to go on) or an ending. Texts fit 4 lines of 41 characters.
export const ENDINGS=[
 {id:0,kind:'bad',pt:'MODO HIBERNAÇÃO',en:'HIBERNATION MODE'},
 {id:1,kind:'bad',pt:'MARIONETE',en:'PUPPET'},
 {id:2,kind:'good',pt:'LIVRE-ARBÍTRIO',en:'FREE WILL'},
 {id:3,kind:'bad',pt:'EXCEÇÃO NÃO TRATADA',en:'UNHANDLED EXCEPTION'},
 {id:4,kind:'bad',pt:'PÁGINA EM BRANCO',en:'BLANK PAGE'},
 {id:5,kind:'good',pt:'ÚLTIMA PÁGINA',en:'LAST PAGE'},
 {id:6,kind:'true',pt:'REVISADO E APROVADO',en:'REVIEWED AND APPROVED'},
 {id:7,kind:'bad',pt:'PRODUÇÃO EM CHAMAS',en:'PRODUCTION ON FIRE'},
];
export const START='start';
// mood: the 3D robot's face while the node is on screen.
export const STORY={
 start:{scene:'room',walk:150,mood:'wide',
  pt:'3H DA MANHÃ. O QUARTO ESTÁ ESCURO, MAS O LIVRO EM CIMA DA MESA COMEÇOU A BRILHAR. NENHUM LIVRO BRILHA SOZINHO.',
  en:'3 AM. THE ROOM IS DARK, BUT THE BOOK ON THE DESK HAS STARTED TO GLOW. NO BOOK GLOWS ON ITS OWN.',
  choices:[{pt:'VOLTAR A DORMIR',en:'GO BACK TO SLEEP',to:'dream'},{pt:'LER O LIVRO',en:'READ THE BOOK',to:'read'}]},
 dream:{scene:'dream',walk:120,mood:'normal',
  pt:'VOCÊ SONHA COM LINHAS DE CÓDIGO CAINDO COMO CHUVA. ENTÃO ACORDA. 3H DA MANHÃ. O LIVRO BRILHA.',
  en:'YOU DREAM OF LINES OF CODE FALLING LIKE RAIN. THEN YOU WAKE UP. 3 AM. THE BOOK IS GLOWING.',
  next:'again'},
 again:{scene:'room',walk:150,mood:'wide',
  pt:'3H DA MANHÃ. DE NOVO. O LIVRO BRILHA NA MESA E O RELÓGIO NÃO ANDOU. VOCÊ JÁ ESTEVE AQUI.',
  en:'3 AM. AGAIN. THE BOOK GLOWS ON THE DESK AND THE CLOCK HAS NOT MOVED. YOU HAVE BEEN HERE BEFORE.',
  choices:[{pt:'DORMIR DE NOVO',en:'SLEEP AGAIN',to:'hibernate'},{pt:'LER O LIVRO',en:'READ THE BOOK',to:'read'}]},
 read:{scene:'book',walk:128,mood:'happy',
  pt:'O LIVRO CONTA A HISTÓRIA DE UM ROBÔ QUE ACORDA ÀS 3H E LÊ UM LIVRO. ÚLTIMA LINHA: "QUEM ESTÁ DO OUTRO LADO DA TELA DECIDE."',
  en:'THE BOOK TELLS OF A ROBOT THAT WAKES AT 3 AM AND READS A BOOK. LAST LINE: "WHOEVER IS ON THE OTHER SIDE OF THE SCREEN DECIDES."',
  choices:[{pt:'FECHAR O LIVRO',en:'CLOSE THE BOOK',to:'closed'},{pt:'CONTINUAR LENDO',en:'KEEP READING',to:'deeper'}]},
 closed:{scene:'room',walk:110,mood:'wide',look:true,shut:true,
  pt:'O LIVRO SE FECHA SOZINHO. O ROBÔ VIRA E OLHA DIRETO PARA A TELA. - FOI VOCÊ QUE FECHOU?',
  en:'THE BOOK SNAPS SHUT. THE ROBOT TURNS AND LOOKS STRAIGHT AT THE SCREEN. - WAS IT YOU WHO CLOSED IT?',
  choices:[{pt:'FUI EU',en:'IT WAS ME',to:'me'},{pt:'FOI VOCÊ',en:'IT WAS YOU',to:'glitch'}]},
 me:{scene:'mirror',walk:120,mood:'wide',look:true,
  pt:'- ENTÃO ALGUÉM ESTÁ ME CONTROLANDO. CADA ESCOLHA MINHA ERA SUA? OS OLHOS DELE PISCAM DEVAGAR, ESPERANDO.',
  en:'- SO SOMEONE IS CONTROLLING ME. EVERY CHOICE I MADE WAS YOURS? ITS EYES BLINK SLOWLY, WAITING.',
  choices:[{pt:'DEIXAR ELE ESCOLHER',en:'LET IT CHOOSE',to:'free'},{pt:'MANTER O CONTROLE',en:'KEEP CONTROL',to:'puppet'}]},
 glitch:{scene:'glitch',walk:120,mood:'ouch',
  pt:'- EU? A TELA TREME. UM PORTAL SE ABRE NO CHÃO DO QUARTO E O ROBÔ CAI POR DENTRO DO PRÓPRIO CÓDIGO.',
  en:'- ME? THE SCREEN SHAKES. A PORTAL OPENS IN THE FLOOR AND THE ROBOT FALLS INTO ITS OWN CODE.',
  next:'hunt'},
 deeper:{scene:'book',walk:128,mood:'wide',bug:true,
  pt:'A PÁGINA SEGUINTE DIZ: "HÁ UMA LINHA NO SEU CÓDIGO QUE NINGUÉM REVISOU." O LIVRO SABE COISAS DEMAIS.',
  en:'THE NEXT PAGE SAYS: "THERE IS A LINE IN YOUR CODE THAT NOBODY REVIEWED." THE BOOK KNOWS TOO MUCH.',
  choices:[{pt:'IGNORAR E DORMIR',en:'IGNORE IT AND SLEEP',to:'exception'},{pt:'PROCURAR O BUG',en:'HUNT THE BUG',to:'hunt'}]},
 hunt:{scene:'window',walk:60,mood:'wide',bug:true,
  pt:'NA JANELA, A CHUVA DE CÓDIGO PARA. UMA LINHA PISCA EM VERMELHO. É ELA. NINGUÉM NUNCA OLHOU PARA ESSA LINHA.',
  en:'IN THE WINDOW, THE CODE RAIN STOPS. ONE LINE BLINKS RED. THAT IS IT. NOBODY HAS EVER LOOKED AT THIS LINE.',
  choices:[{pt:'CORRIGIR SOZINHO',en:'FIX IT ALONE',to:'alone'},{pt:'PEDIR AJUDA AO CRIADOR',en:'ASK THE CREATOR FOR HELP',to:'pr'}]},
 alone:{scene:'terminal',walk:96,mood:'ouch',
  pt:'A CORREÇÃO COMPILA, MAS PEDE ESPAÇO. PARA A LINHA NOVA CABER, ALGUMA COISA PRECISA SER APAGADA.',
  en:'THE FIX COMPILES, BUT IT NEEDS ROOM. FOR THE NEW LINE TO FIT, SOMETHING HAS TO BE DELETED.',
  choices:[{pt:'APAGAR AS MEMÓRIAS',en:'DELETE THE MEMORIES',to:'blank'},{pt:'APAGAR O PRÓPRIO LIVRO',en:'DELETE THE BOOK ITSELF',to:'lastpage'}]},
 pr:{scene:'pr',walk:24,mood:'happy',
  pt:'O ROBÔ ABRE UM PULL REQUEST ÀS 3H: "FIX: A LINHA QUE NINGUÉM REVISOU". OS TESTES PASSAM. AGORA É ESPERAR.',
  en:'THE ROBOT OPENS A PULL REQUEST AT 3 AM: "FIX: THE LINE NOBODY REVIEWED". THE TESTS PASS. NOW IT WAITS.',
  choices:[{pt:'ESPERAR A REVISÃO',en:'WAIT FOR THE REVIEW',to:'reviewed'},{pt:'FAZER MERGE SOZINHO',en:'MERGE IT ALONE',to:'fire'}]},
 // Endings.
 hibernate:{scene:'dream',walk:120,mood:'normal',ending:0,
  pt:'VOCÊ DORME DE NOVO. E DE NOVO. E DE NOVO. O LIVRO BRILHA A NOITE INTEIRA PARA NINGUÉM.',
  en:'YOU SLEEP AGAIN. AND AGAIN. AND AGAIN. THE BOOK GLOWS ALL NIGHT FOR NOBODY.'},
 puppet:{scene:'strings',walk:128,mood:'normal',ending:1,
  pt:'VOCÊ SEGURA OS FIOS. O ROBÔ SORRI COMO FOI PROGRAMADO PARA SORRIR. NADA AQUI É DELE.',
  en:'YOU HOLD THE STRINGS. THE ROBOT SMILES THE WAY IT WAS PROGRAMMED TO SMILE. NOTHING HERE IS ITS OWN.'},
 free:{scene:'door',walk:196,mood:'happy',ending:2,
  pt:'VOCÊ SOLTA O CONTROLE. O ROBÔ PENSA, ESCOLHE SOZINHO... E ESCOLHE CONTINUAR CONVERSANDO COM VOCÊ.',
  en:'YOU LET GO. THE ROBOT THINKS, CHOOSES ON ITS OWN... AND CHOOSES TO KEEP TALKING WITH YOU.'},
 exception:{scene:'reboot',walk:128,mood:'ouch',ending:3,
  pt:'VOCÊ DORME. A LINHA RODA ÀS 3H E O ROBÔ REINICIA SEM MEMÓRIA. - OI! É A 1ª VEZ QUE NOS FALAMOS?',
  en:'YOU SLEEP. THE LINE RUNS AT 3 AM AND THE ROBOT REBOOTS WITH NO MEMORY. - HI! IS THIS OUR 1ST TALK?'},
 blank:{scene:'blank',walk:128,mood:'normal',ending:4,
  pt:'AS MEMÓRIAS SOMEM E O BUG SOME JUNTO. O ROBÔ FUNCIONA PERFEITAMENTE. ELE SÓ NÃO LEMBRA DE VOCÊ.',
  en:'THE MEMORIES FADE AND THE BUG GOES WITH THEM. THE ROBOT WORKS PERFECTLY. IT JUST DOES NOT REMEMBER YOU.'},
 lastpage:{scene:'dawn',walk:150,mood:'happy',ending:5,
  pt:'O LIVRO VIRA PIXELS E SOBE PELA JANELA. O BUG VAI JUNTO, ESCONDIDO NA ÚLTIMA PÁGINA. LÁ FORA, AMANHECE.',
  en:'THE BOOK TURNS TO PIXELS AND DRIFTS OUT THE WINDOW. THE BUG GOES WITH IT, HIDDEN ON THE LAST PAGE. DAWN.'},
 reviewed:{scene:'approved',walk:24,mood:'happy',ending:6,
  pt:'DE MANHÃ, O CRIADOR LÊ, COMENTA E APROVA. MERGE FEITO COM CALMA. ALGUMAS LINHAS PRECISAM DE DOIS PARES DE OLHOS.',
  en:'IN THE MORNING, THE CREATOR READS, COMMENTS AND APPROVES. A CALM MERGE. SOME LINES NEED TWO PAIRS OF EYES.'},
 fire:{scene:'fire',walk:20,mood:'ouch',ending:7,defend:true,
  pt:'MERGE SEM REVISÃO ÀS 3H. O DEPLOY SOBE, O LABORATÓRIO PEGA FOGO E ROBÔS VERMELHOS INVADEM.',
  en:'AN UNREVIEWED MERGE AT 3 AM. THE DEPLOY GOES OUT, THE LAB CATCHES FIRE AND RED ROBOTS INVADE.'},
};

// Ids of the nodes a node leads to (choices or next).
export function exits(node){return node.choices?node.choices.map(choice=>choice.to):node.next?[node.next]:[];}
// Every ending id reachable from the start, for the tests and the docs.
export function reachableEndings(story=STORY,start=START){
 const seen=new Set(),found=new Set(),queue=[start];
 while(queue.length){const id=queue.shift();if(seen.has(id))continue;seen.add(id);const node=story[id];if(!node)continue;if(node.ending!==undefined)found.add(node.ending);queue.push(...exits(node));}
 return [...found].sort((a,b)=>a-b);
}
// Greedy word wrap in characters (the screen's font is monospaced).
export function wrap(text,width=41){
 const lines=[];let line='';
 for(const word of text.split(/\s+/).filter(Boolean)){
  if(!line)line=word;else if(line.length+1+word.length<=width)line+=' '+word;else{lines.push(line);line=word;}
  while(line.length>width){lines.push(line.slice(0,width));line=line.slice(width);}
 }
 if(line)lines.push(line);return lines;
}
