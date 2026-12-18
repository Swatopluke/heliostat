import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os';import {join} from 'node:path'
import {expect,test} from 'vitest'
import {loadGame,serialize} from '../src/store'
import {newGame} from '../src/game'
const dir=mkdtempSync(join(tmpdir(),'heliostat-'))
test('roundtrip survives clock/data and rejects old',()=>{const g=newGame('Pelagos');g.hour=999999;const p=join(dir,'a.db');writeFileSync(p,serialize(g));const l=loadGame(p);expect(l?.hour).toBe(999999);expect(l?.world.star.name).toBe('First Crossing')
const old=join(dir,'old.db');writeFileSync(old,JSON.stringify({version:1,hour:1,game:null}));expect(loadGame(old)).toBeUndefined();rmSync(dir,{recursive:true,force:true})})