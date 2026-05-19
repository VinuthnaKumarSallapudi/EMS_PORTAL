import logging
import smtplib
from email.message import EmailMessage

from app.core.config import settings

logger = logging.getLogger(__name__)


def _build_email_html(title: str, intro: str, rows: list[tuple[str, str]], footer: str) -> str:
    details = "".join(
        f"""
        <tr>
          <td style="padding:10px 0;color:#6b7280;font-size:14px;width:140px;">{label}</td>
          <td style="padding:10px 0;color:#111827;font-size:14px;font-weight:600;">{value}</td>
        </tr>
        """
        for label, value in rows
    )
    return f"""
    <html>
      <body style="margin:0;padding:0;background:#f4f7fb;font-family:Segoe UI,Arial,sans-serif;color:#111827;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f4f7fb;padding:32px 16px;">
          <tr>
            <td align="center">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:640px;background:#ffffff;border-radius:20px;overflow:hidden;box-shadow:0 20px 40px rgba(15,23,42,0.08);">
                <tr>
                  <td style="padding:28px 32px;background:linear-gradient(135deg,#0f766e,#1d4ed8);color:#ffffff;">
                    <div style="font-size:12px;letter-spacing:0.14em;text-transform:uppercase;opacity:0.84;">Employee Portal</div>
                    <h1 style="margin:12px 0 0;font-size:28px;line-height:1.2;">{title}</h1>
                  </td>
                </tr>
                <tr>
                  <td style="padding:32px;">
                    <p style="margin:0 0 20px;font-size:15px;line-height:1.7;color:#374151;">{intro}</p>
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;background:#f8fafc;border:1px solid #e5e7eb;border-radius:14px;padding:16px;">
                      {details}
                    </table>
                    <div style="margin-top:24px;padding:16px 18px;background:#eff6ff;border-left:4px solid #2563eb;border-radius:12px;color:#1f2937;font-size:14px;line-height:1.7;">
                      {footer}
                    </div>
                    <p style="margin:24px 0 0;color:#6b7280;font-size:13px;line-height:1.6;">
                      If you did not expect this email, please contact your administrator.
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </body>
    </html>
    """


def _build_plain_text(title: str, intro: str, rows: list[tuple[str, str]], footer: str) -> str:
    details = "\n".join(f"{label}: {value}" for label, value in rows)
    return f"{title}\n\n{intro}\n\n{details}\n\n{footer}\n"


def _send_email(subject: str, to_email: str, plain_text: str, html_body: str) -> None:
    if not all([settings.smtp_host, settings.smtp_username, settings.smtp_password, settings.smtp_from_email]):
        logger.warning("SMTP settings are incomplete. Skipping email for %s", to_email)
        return

    email = EmailMessage()
    email["Subject"] = subject
    email["From"] = f"{settings.smtp_from_name} <{settings.smtp_from_email}>"
    email["To"] = to_email
    email.set_content(plain_text)
    email.add_alternative(html_body, subtype="html")

    with smtplib.SMTP(settings.smtp_host, settings.smtp_port) as server:
        server.starttls()
        server.login(settings.smtp_username, settings.smtp_password)
        server.send_message(email)


def send_employee_credentials_email(to_email: str, employee_name: str, password: str) -> None:
    title = "Welcome to the Employee Portal"
    intro = (
        f"Hello {employee_name}, your account has been created successfully. "
        "Use the credentials below to sign in for the first time."
    )
    rows = [("Email", to_email), ("Temporary Password", password)]
    footer = "After logging in, you can keep this password or update it from your profile."
    _send_email(
        "Your Employee Portal Credentials",
        to_email,
        _build_plain_text(title, intro, rows, footer),
        _build_email_html(title, intro, rows, footer),
    )


def send_password_reset_email(to_email: str, employee_name: str, password: str) -> None:
    title = "Your Password Has Been Reset"
    intro = (
        f"Hello {employee_name}, a new system-generated password has been created for your account. "
        "Please use it to sign in again."
    )
    rows = [("Email", to_email), ("New Temporary Password", password)]
    footer = "Once you log in, you can update this password from your profile whenever you want."
    _send_email(
        "Your Employee Portal Password Was Reset",
        to_email,
        _build_plain_text(title, intro, rows, footer),
        _build_email_html(title, intro, rows, footer),
    )
