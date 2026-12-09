import smtplib
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
from app.core.config import settings

class EmailService:
    @staticmethod
    def _send(to_email: str, subject: str, html_content: str) -> None:
        """Helper method to authenticate and transmit email via SMTP server."""
        # Check if email config is placeholder or blank
        if (not settings.SMTP_USERNAME or 
            "placeholder" in settings.SMTP_USERNAME or 
            not settings.SMTP_PASSWORD or 
            "placeholder" in settings.SMTP_PASSWORD or
            not settings.resolved_smtp_from_email or
            "placeholder" in settings.resolved_smtp_from_email):
            print(f"[MOCK EMAIL] Sending mail to: {to_email} | Subject: '{subject}'\nContent:\n{html_content[:300]}...\n")
            return

        try:
            message = MIMEMultipart("alternative")
            message["Subject"] = subject
            message["From"] = settings.resolved_smtp_from_email
            message["To"] = to_email

            part = MIMEText(html_content, "html")
            message.attach(part)

            # Establish connection
            with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT) as server:
                server.starttls()
                server.login(settings.SMTP_USERNAME, settings.SMTP_PASSWORD)
                server.sendmail(settings.resolved_smtp_from_email, to_email, message.as_string())
            print(f"Email sent to {to_email} with subject: {subject}")
        except Exception as e:
            print(f"SMTP error sending email to {to_email}: {e}")

    @classmethod
    def send_welcome_email(cls, to_email: str, full_name: str) -> None:
        html = f"""
        <html>
            <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333;">
                <h2>Welcome to Document Manager, {full_name or 'User'}!</h2>
                <p>Thank you for registering. You can now start securely uploading and organizing your files.</p>
                <p>Best regards,<br/>The Document Manager Team</p>
            </body>
        </html>
        """
        cls._send(to_email, "Welcome to Document Manager", html)

    @classmethod
    def send_password_reset_email(cls, to_email: str, reset_url: str) -> None:
        html = f"""
        <html>
            <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333;">
                <h2>Reset Your Password</h2>
                <p>We received a request to reset your password. Click the link below to configure a new password:</p>
                <p><a href="{reset_url}" style="background-color: #008CBA; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px;">Reset Password</a></p>
                <p>If you did not make this request, your account is still secure and you can ignore this.</p>
            </body>
        </html>
        """
        cls._send(to_email, "Reset your password", html)

    @classmethod
    def send_file_shared_email(cls, to_email: str, owner_name: str, file_name: str, permission: str) -> None:
        html = f"""
        <html>
            <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333;">
                <h2>New File Shared With You</h2>
                <p><strong>{owner_name}</strong> has shared a document with you.</p>
                <p><strong>File Name:</strong> {file_name}</p>
                <p><strong>Permission Level:</strong> {permission}</p>
                <p>Log in to your account dashboard to view and access the file.</p>
            </body>
        </html>
        """
        cls._send(to_email, f"File shared with you: {file_name}", html)

    @classmethod
    def send_security_notification(cls, to_email: str, title: str, description: str) -> None:
        html = f"""
        <html>
            <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333;">
                <h2 style="color: #D9534F;">Security Alert: {title}</h2>
                <p>{description}</p>
                <p>If this action wasn't performed by you, please check your credentials and change your password immediately.</p>
            </body>
        </html>
        """
        cls._send(to_email, f"Security Alert: {title}", html)
