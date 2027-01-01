import type { Session } from '@supabase/supabase-js';

/** No basta una sesión: debe estar verificada como propietaria para su propio token. */
export function ownerSessionVerificada(session:Session|null,role:{token:string;owner:boolean}|null):Session|null {
    return session && role?.owner && role.token===session.access_token ? session : null;
}
