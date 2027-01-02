// Who else, besides the robot, the anime look (anime-look.js) paints as a cel:
// flat tones, ink around each piece, twelve drawings a second. The look is
// fetched on its own and may come before or after them, so both sign in here.
const cast=new Set();let look=null;
export function joinCast(root){cast.add(root);look?.adopt(root);}
export function leaveCast(root){cast.delete(root);look?.release(root);}
export function setLook(next){look=next;if(look)for(const root of cast)look.adopt(root);}
