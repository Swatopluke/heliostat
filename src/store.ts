import type {Game} from './model'
const key='heliostat.save.v1'
export function serialize(g:Game){return JSON.stringify(g)}
export function save(g:Game){try{localStorage.setItem(key,serialize(g))}catch{}}
export function load():Game|null{try{const s=localStorage.getItem(key);if(!s)return null;const g=JSON.parse(s) as Game;if(g?.version!==1||!g.world?.bodies?.length)return null;return g}catch{return null}}
export function clear(){localStorage.removeItem(key)}