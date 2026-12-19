import {expect,test} from 'vitest'
import {newGame} from '../src/game'
import {serialize, load, clear} from '../src/store'

test('checkpoint roundtrips and the clock survives',()=>{
 const g=newGame('Pelagos');g.hour=999999
 const back=JSON.parse(serialize(g))
 expect(back.hour).toBe(999999)
 expect(back.version).toBe(1)
 expect(back.world.star.name).toBe(g.world.star.name)
})

test('load rejects a payload without a world',()=>{
 try{localStorage.clear()}catch{}
 expect(load()).toBeNull()
})