from pydantic_settings import BaseSettings

class Settings(BaseSettings):
    SUPABASE_URL: str
    SUPABASE_ANON_KEY: str
    SUPABASE_SERVICE_ROLE_KEY: str
    
    REDIS_URL: str = "redis://localhost:6379/0"
    
    SMTP_HOST: str = "smtp.gmail.com"
    SMTP_PORT: int = 587
    SMTP_USERNAME: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_FROM_EMAIL: str = ""
    SMTP_FROM: str = ""
    
    FRONTEND_URL: str = "http://localhost:3000"
    SIGNED_URL_EXPIRATION: int = 900 # Default to 15 minutes
    
    # File Size Limits (in Bytes)
    MAX_SIZE_PDF: int = 52428800      # 50 MB
    MAX_SIZE_DOCX: int = 52428800     # 50 MB
    MAX_SIZE_KEY: int = 104857600     # 100 MB
    MAX_SIZE_IMAGE: int = 20971520    # 20 MB
    MAX_SIZE_CSV: int = 104857600     # 100 MB
    MAX_SIZE_TXT: int = 20971520      # 20 MB
    
    class Config:
        env_file = ".env"
        extra = "ignore"

    @property
    def resolved_smtp_from_email(self) -> str:
        """
        Prefer SMTP_FROM_EMAIL, but keep backward compatibility with older env files
        that still use SMTP_FROM.
        """
        return self.SMTP_FROM_EMAIL or self.SMTP_FROM or self.SMTP_USERNAME

settings = Settings()
