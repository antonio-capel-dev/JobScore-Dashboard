import {test} from 'node:test';
import assert from 'node:assert/strict';
import {crearOfertasDemo} from '../src/data/demoOffers.ts';
import {ownerSessionVerificada} from '../src/utils/accessRole.ts';

const now=Date.parse('2027-01-01T10:00:00Z');
const session={access_token:'token-fixture',user:{id:'fixture-id'}};

test('la demo es reproducible, independiente y no ofrece empleos reales',()=>{
    const rows=crearOfertasDemo(now);
    assert.equal(rows.length,8);
    assert.ok(rows.every(r=>r.id<0&&r.empresa.startsWith('Empresa ficticia')&&r.fuente.endsWith('(demo)')&&!r.url_oferta));
    assert.ok(rows.every(r=>!r.notas&&!r.estado_candidatura&&!r.recomendacion&&!r.brecha_principal));
    assert.deepEqual(rows,crearOfertasDemo(now));
});
test('una sesión no verificada no abre el panel del propietario',()=>{
    assert.equal(ownerSessionVerificada(session,null),null);
    assert.equal(ownerSessionVerificada(session,{token:'token-fixture',owner:false}),null);
});
test('una autorización antigua no sirve para otro token',()=>{
    assert.equal(ownerSessionVerificada(session,{token:'old-fixture',owner:true}),null);
});
test('solo la sesión propietaria con token verificado abre el panel',()=>{
    assert.equal(ownerSessionVerificada(session,{token:'token-fixture',owner:true}),session);
});
test('al cerrar sesión se revoca inmediatamente el acceso visual',()=>{
    assert.equal(ownerSessionVerificada(null,{token:'token-fixture',owner:true}),null);
});
