import sys
import unittest
from pathlib import Path
from unittest.mock import Mock
from email.message import EmailMessage
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"src"))
from conciliar_candidaturas import canonical_job_url,parse_receipt,deduplicate,send_batch

def email_fixture(subject, body, sender="notifications@indeed.com", auth="indeed.com", msgid="fixture-a"):
    m=EmailMessage()
    m["From"]=sender
    m["To"]="fixture@example.invalid"
    m["Subject"]=subject
    m["Date"]="Fri, 01 Jan 2027 15:00:00 +0100"
    m["Message-ID"]=f"<{msgid}@example.invalid>"
    if auth:
        m["Authentication-Results"]=f"mx.google.com; dmarc=pass header.from={auth}"
    m.set_content(body)
    return m.as_bytes()

class LedgerTests(unittest.TestCase):
    def test_receipt_not_raw_email(self):
        raw=email_fixture("Solicitud en Indeed: Python junior","Tu solicitud ha sido enviada. https://es.indeed.com/viewjob?jk=0123456789abcdef&token=sensitive")
        e=parse_receipt(raw)
        self.assertEqual(e["event_type"],"ack")
        self.assertEqual(e["job_url"],"https://es.indeed.com/viewjob?jk=0123456789abcdef")
        self.assertNotIn("sensitive",str(e))
        self.assertNotIn("fixture@example",str(e))
        self.assertTrue(e["review_required"]) # empresa no identificada
        self.assertEqual(len(deduplicate([e,e])),1)

    def test_draft_and_alert_ignored(self):
        for subject in ("You're almost there – want to finish your application?","Job Alert: Python","Candidato, solicita ya el empleo"):
            self.assertIsNone(parse_receipt(email_fixture(subject,"your draft application",sender="jobs@ciklum.com",auth="ciklum.com")))

    def test_spoof_not_confirmed(self):
        fake=email_fixture("Solicitud en Indeed: Python","Tu solicitud ha sido enviada.",auth=None)
        self.assertEqual(parse_receipt(fake)["event_type"],"pending")
        self.assertIsNone(parse_receipt(email_fixture("Solicitud en Indeed: Python","Tu solicitud ha sido enviada.",sender="x@indeed.com.evil.example",auth="evil.example")))

    def test_multiple_urls_ambiguous(self):
        e=parse_receipt(email_fixture("Solicitud en Indeed: Python","Tu solicitud ha sido enviada. https://es.indeed.com/viewjob?jk=0123456789abcdef https://es.indeed.com/viewjob?jk=abcdef1234567890"))
        self.assertIsNone(e["job_url"])
        self.assertTrue(e["review_required"])

    def test_tivrin_and_bob(self):
        a=email_fixture('[Kit Empleo] Resumen de tu postulación "Desarrollador"',"Resumen de tu postulación. https://www.kitempleo.es/empleo/609107077/desarrollador/",sender="no-reply@tivrin.com",auth="tivrin.com")
        self.assertEqual(parse_receipt(a)["source"],"kitempleo")
        b=email_fixture("Your application was received","Thank you for applying to the Software Builder position at Example Corp. Your application was received.",sender="no-reply@hibob.com",auth="hibob.com")
        self.assertEqual(parse_receipt(b)["employer"],"Example Corp")

    def test_send_mock_only_once(self):
        e=parse_receipt(email_fixture("Solicitud en Indeed: Python","Tu solicitud ha sido enviada."))
        post=Mock(return_value=Mock(status_code=200,**{"json.return_value":{"received":1,"saved":1,"duplicates":0}}))
        self.assertEqual(send_batch([e],"fixture",post),{"received":1,"saved":1,"duplicates":0})
        post.assert_called_once()
        self.assertFalse(post.call_args.kwargs["allow_redirects"])
        post.reset_mock()
        post.return_value.status_code=429
        with self.assertRaises(RuntimeError):
            send_batch([e],"fixture",post)
        post.assert_called_once()

    def test_interview_requires_unambiguous_link(self):
        raw=email_fixture("Solicitud en Indeed: Python","We would like to invite you to an interview. https://es.indeed.com/viewjob?jk=0123456789abcdef")
        self.assertEqual(parse_receipt(raw)["event_type"],"interview")
        raw=email_fixture("Solicitud en Indeed: Python","We would like to invite you to an interview.")
        self.assertEqual(parse_receipt(raw)["event_type"],"pending")

    def test_url_no_redirects_profiles_or_false_host(self):
        for url in ("https://linkedin.com.evil.com/jobs/view/4486581671","https://www.linkedin.com/in/example","https://user:pass@www.linkedin.com/jobs/view/4486581671","https://mail.google.com/mail/u/0/#inbox"):
            self.assertIsNone(canonical_job_url(url))

if __name__=="__main__":
    unittest.main()
