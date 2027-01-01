"""Concilia acuses de empleo en modo local. Sin red salvo flags explícitos.
No guarda ni envía el mensaje original, direcciones personales ni claves.
"""
from __future__ import annotations

import argparse
from datetime import datetime, timedelta, timezone
from email import policy
from email.parser import BytesParser
from email.utils import parseaddr, parsedate_to_datetime
from hashlib import sha256
from html import unescape
from html.parser import HTMLParser
import imaplib
import json
import os
from pathlib import Path
import re
from urllib.parse import urlsplit, parse_qs

# Un correo desconocido no se trata como prueba automática de postulación.
DOMAINS = {
    "indeed.com": "indeed", "indeedemail.com": "indeed",
    "linkedin.com": "linkedin", "kitempleo.es": "kitempleo",
    "tivrin.com": "kitempleo", "hibob.com": "hibob", "ciklum.com": "ciklum",
}
# ASCII deliberadamente: la búsqueda IMAP no admite tildes sin negociar UTF-8.
# Kit Empleo usa «Resumen de tu postulación» en el asunto.
GMAIL_QUERY = ('{from:indeed.com from:indeedemail.com from:linkedin.com from:kitempleo.es '
               'from:tivrin.com from:hibob.com from:ciklum.com} '
               '{subject:solicitud subject:candidatura subject:application subject:postulacion '
               'subject:applying subject:resumen}')

class TextAndLinks(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.text, self.links = [], []
        self.skip = 0

    def handle_starttag(self, tag, attrs):
        if tag in {"script", "style", "head"}:
            self.skip += 1
        if tag == "a" and not self.skip:
            href = dict(attrs).get("href")
            if href:
                self.links.append(href)

    def handle_endtag(self, tag):
        if tag in {"script", "style", "head"} and self.skip:
            self.skip -= 1

    def handle_data(self, data):
        if not self.skip:
            self.text.append(data)


def canonical_job_url(value: str) -> str | None:
    try:
        u = urlsplit(unescape(value))
        if u.scheme != "https" or not u.hostname or u.username or u.password or u.port:
            return None
        h = u.hostname.lower()
    except ValueError:
        return None
    if h == "linkedin.com" or h.endswith(".linkedin.com"):
        m = re.fullmatch(r"/(?:comm/)?jobs/view/(?:[a-z0-9-]+-)?(\d{6,20})/?", u.path, re.I)
        if m:
            return f"https://www.linkedin.com/jobs/view/{m[1]}/"
    if h == "indeed.com" or h.endswith(".indeed.com"):
        if u.path.rstrip("/") == "/viewjob":
            ids = parse_qs(u.query).get("jk", [])
            if len(ids) == 1 and re.fullmatch(r"[a-fA-F0-9]{16}", ids[0]):
                return f"https://es.indeed.com/viewjob?jk={ids[0].lower()}"
    if h == "kitempleo.es" or h.endswith(".kitempleo.es"):
        m = re.fullmatch(r"/empleo/(\d{5,20})(?:/[^/]+)?/?", u.path)
        if m:
            return f"https://www.kitempleo.es/empleo/{m[1]}/"
    if h == "explore-jobs.ciklum.com":
        m = re.fullmatch(r"/en/sites/ciklum-career/job/(\d{2,12})/?", u.path)
        if m:
            return f"https://explore-jobs.ciklum.com/en/sites/ciklum-career/job/{m[1]}"
    return None

def _sender_domain(message):
    addr = parseaddr(message.get("From", ""))[1]
    domain = addr.rsplit("@", 1)[-1].lower() if "@" in addr else ""
    for expected in DOMAINS:
        if domain == expected or domain.endswith("." + expected):
            return expected
    return None

def _authenticated(message, domain):
    # Solo el primer resultado de autenticación añadido por Gmail. No se debe
    # buscar un «pass» en cabeceras posteriores introducidas por un remitente.
    # Esta comprobación presupone MIME leído del buzón de Gmail de confianza.
    headers = message.get_all("Authentication-Results", [])
    if not headers:
        return False
    value = str(headers[0]).lower().strip()
    if not value.startswith("mx.google.com;"):
        return False
    matches = re.findall(r"(?:^|;)\s*dmarc=(pass|fail|none|temperror|permerror|bestguesspass)\b[^;]*?\bheader\.from=([a-z0-9.-]+)",value)
    if len(matches) != 1:
        return False
    result, authenticated = matches[0]
    authenticated = authenticated.rstrip(".")
    return result == "pass" and (authenticated == domain or authenticated.endswith("." + domain))

def _message_parts(part):
    # No inspeccionar mensajes reenviados como adjuntos ni sus partes hijas.
    if part.get_content_disposition() == "attachment" or part.get_content_maintype() == "message":
        return
    if part.is_multipart():
        for child in part.iter_parts():
            yield from _message_parts(child)
    else:
        yield part

def _content(message):
    text, links = [], []
    for part in _message_parts(message):
        kind = part.get_content_type()
        if kind in {"text/plain", "text/html"}:
            try:
                content = part.get_content()
            except (ValueError, LookupError, UnicodeError):
                continue
            if not isinstance(content, str):
                continue
            if kind == "text/html":
                parser = TextAndLinks()
                parser.feed(content[:200000])
                text.append(" ".join(parser.text))
                links.extend(parser.links)
            else:
                text.append(content[:200000])
                links.extend(re.findall(r"https://[^\s<>\"']+", content[:200000]))
    return re.sub(r"\s+", " ", " ".join(text)).strip(), links

def _safe_label(value, limit):
    value = re.sub(r"\s+", " ", value).strip(" .")
    if not value or len(value) > limit or "@" in value or "https://" in value.lower():
        return None
    return value

def _indeed_completion_link(link):
    try:
        u = urlsplit(unescape(link))
        host = u.hostname or ""
        return (u.scheme == "https" and not u.username and not u.password and not u.port
                and (host == "indeed.com" or host.endswith(".indeed.com"))
                and "finishappredirect" in u.path.lower().split("/"))
    except ValueError:
        return False

def parse_receipt(raw: bytes) -> dict | None:
    message = BytesParser(policy=policy.default).parsebytes(raw)
    domain = _sender_domain(message)
    if not domain:
        return None
    source = DOMAINS[domain]
    subject = str(message.get("Subject", ""))
    body, links = _content(message)
    subject_lower = subject.lower()
    # No confundir alertas, invitaciones a aplicar o borradores con candidaturas enviadas.
    if any(x in subject_lower for x in ("you’re almost there", "you're almost there", "draft application", "solicita ya", "job alert", "alerta de empleo", "empleos recomendados")):
        return None
    title, employer = None, "No verificada"
    for pattern in (
        r"(?i)^(?:Solicitud en Indeed|Completa tu solicitud|Tu solicitud)\s*:\s*(.+)$",
        r'(?i)Resumen de tu postulaci[oó]n\s*["“](.+?)["”]',
        r"(?i)Your application as (.+)$",
        r"(?i)Solicitud (?:enviada|recibida) para\s*[:\-]?\s*(.+)$",
    ):
        m = re.search(pattern, subject)
        if m:
            title = _safe_label(m.group(1), 300)
            break
    m = re.search(r"(?i)thank you for applying to the (.{2,200}?) position at (.{2,150}?)(?:[.!]|\s+Your application)", body)
    if m:
        title = _safe_label(m.group(1), 300) or title
        employer = _safe_label(m.group(2), 200) or employer
    m = re.search(r"(?i)received your application for (.{2,200}?)(?:\s*\.\s*If|\s*\.\s*We|[.!]|$)", body)
    if m and not title:
        title = _safe_label(m.group(1), 300)
    # Ciklum es el remitente corporativo, no una plataforma intermediaria.
    if source == "ciklum":
        employer = "Ciklum"
    # Tivrin solo acredita las plantillas de postulación a Kit Empleo, no cualquier mensaje reenviado.
    if domain == "tivrin.com" and not ("[kit empleo]" in subject_lower and "resumen de tu postulación" in body.lower()):
        return None
    if not title:
        return None
    # El estado se determina por confirmaciones explícitas en el cuerpo.
    # Respuestas ambiguas requieren revisión humana y no adelantan el Kanban.
    receipt = bool(re.search(r"(?i)(tu solicitud ha sido enviada|your application (?:was|has been) received|received your application|thank you for applying to the|resumen de tu postulación)",body))
    authenticated = _authenticated(message, domain)
    # Un acuse de Indeed con acción pendiente no acredita la finalización
    # de la candidatura externa, aunque diga que se ha enviado por Indeed.
    needs_completion = source == "indeed" and subject_lower.startswith("completa tu solicitud")
    needs_completion = needs_completion or (source == "indeed" and any(_indeed_completion_link(link) for link in links))
    stage = "ack" if receipt and authenticated and not needs_completion else "pending"
    # Estados más avanzados solo con texto inequívoco y remitente autenticado.
    # Si el enlace no identifica una oferta exacta, se mantiene para revisión.
    if authenticated and not needs_completion:
        if re.search(r"(?i)(we (?:will not|won.t) (?:move|be moving) forward with your application|hemos decidido no continuar con tu candidatura|no has sido seleccionado para el puesto)",body):
            stage="rejected"
        elif re.search(r"(?i)(we (?:would like to|are pleased to) invite you (?:to|for) an interview|te invitamos a una entrevista|queremos invitarte a una entrevista)",body):
            stage="interview"
        elif re.search(r"(?i)(we invite you to complete (?:a|the) technical (?:test|assessment)|te invitamos a (?:realizar|completar) (?:la|una) prueba t[eé]cnica)",body):
            stage="test"
    if stage == "pending" and not receipt and not any(x in subject_lower for x in ("application","solicitud","candidatura","postulación")):
        return None
    urls = sorted(set(filter(None, (canonical_job_url(link.rstrip(".,)")) for link in links))))
    # Varios IDs implican que no se puede atribuir inequívocamente un enlace.
    url = urls[0] if len(urls)==1 else None
    if stage in {"interview","rejected","test"} and not url:
        stage="pending"
    try:
        date = parsedate_to_datetime(message.get("Date", ""))
        if date.tzinfo is None:
            return None
        timestamp = date.astimezone(timezone.utc).isoformat(timespec="seconds")
    except (TypeError, ValueError, OverflowError):
        return None
    # El hash se usa para idempotencia. Nunca se conserva el Message-ID original.
    key = sha256((source+"|"+str(message.get("Message-ID") or "")+"|"+timestamp+"|"+title+"|"+(url or "")).encode()).hexdigest()
    return dict(event_key=key, source=source, event_type=stage, employer=employer,job_title=title,
                job_url=url, occurred_at=timestamp, review_required=(stage=="pending" or not url or employer=="No verificada"))

def deduplicate(events):
    return list({e["event_key"]:e for e in events}.values())

def scan_gmail(account, password, days=7, limit=200, imap_factory=imaplib.IMAP4_SSL):
    """Solo correos laborales de remitentes permitidos. Nunca cambia flags ni guarda el MIME."""
    since = (datetime.now(timezone.utc)-timedelta(days=days)).strftime("%d-%b-%Y")
    emails=[]
    with imap_factory("imap.gmail.com",993,timeout=30) as client:
        client.login(account,password)
        if client.select("INBOX",readonly=True)[0]!="OK":
            raise RuntimeError("No se pudo abrir Gmail en solo lectura")
        # Acota a remitentes y asuntos laborales; vuelve a validar el remitente al parsear.
        status, result=client.uid("search", None, "SINCE", since, "X-GM-RAW", '"'+GMAIL_QUERY+'"')
        if status!="OK":
            raise RuntimeError("No se pudo buscar confirmaciones laborales")
        uids=result[0].split()
        if len(uids)>limit:
            raise RuntimeError("Hay más confirmaciones potenciales que el límite; reduce la ventana")
        for uid in uids:
            status, records=client.uid("fetch",uid,"(BODY.PEEK[])")
            if status!="OK":
                raise RuntimeError("No se completó la lectura; lote no enviado")
            for item in records:
                if isinstance(item,tuple) and isinstance(item[1],bytes):
                    event=parse_receipt(item[1])
                    if event:
                        emails.append(event)
    return deduplicate(emails)

def send_batch(events, token, post=None):
    if not events:
        return {"received":0,"saved":0,"duplicates":0}
    if not token:
        raise RuntimeError("Falta JOBSCORE_API_KEY")
    if post is None:
        import requests
        post=requests.post
    totals={"received":0,"saved":0,"duplicates":0}
    for start in range(0,len(events),100):
        batch=events[start:start+100]
        for e in batch:
            if e.get("job_url") and canonical_job_url(e["job_url"])!=e["job_url"]:
                raise RuntimeError("URL no canónica; lote no enviado")
        response=post("https://jobscore-dashboard.onrender.com/applications/events",
            headers={"x-api-key":token},json={"events":batch},timeout=30,allow_redirects=False)
        if response.status_code!=200:
            raise RuntimeError(f"Registro no confirmado (HTTP {response.status_code}); no se reenvió automáticamente")
        result=response.json()
        for k in totals:
            if not isinstance(result.get(k),int):
                raise RuntimeError("Respuesta no verificable; no se reenvió")
            totals[k]+=result[k]
    return totals

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    source=parser.add_mutually_exclusive_group(required=True)
    source.add_argument("--fixture",type=Path,help="Archivo .eml ficticio local (sin red)")
    source.add_argument("--gmail",action="store_true",help="Lectura real, limitada a acuses, requiere autorización")
    parser.add_argument("--days",type=int,default=7)
    parser.add_argument("--enviar",action="store_true",help="Envío real explícito, solo tras revisar una ejecución local")
    args=parser.parse_args()
    if args.enviar and not args.gmail:
        parser.error("Se prohíbe enviar fixtures a producción")
    if not 1<=args.days<=30:
        parser.error("La ventana debe ser 1–30 días")
    try:
        if args.fixture:
            e=parse_receipt(args.fixture.read_bytes())
            events=[e] if e else []
        else:
            events=scan_gmail(os.environ["JOBSCORE_GMAIL_ACCOUNT"],os.environ["GMAIL_APP_PASSWORD"],args.days)
        print(json.dumps({"events":len(events),"review":sum(e["review_required"] for e in events),"submitted":sum(e["event_type"]=="ack" for e in events)},ensure_ascii=False))
        if args.enviar:
            print(json.dumps(send_batch(events,os.environ.get("JOBSCORE_API_KEY"))))
        else:
            print("Simulación: ningún evento fue enviado.")
    except (RuntimeError,KeyError,imaplib.IMAP4.error,OSError,ValueError):
        parser.exit(1,"No se pudo verificar el lote; no continuar ni reintentar sin revisar.\n")

if __name__=="__main__":
    main()
