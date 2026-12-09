import io
from PIL import Image
from fastapi import HTTPException, status

class ThumbnailService:
    @staticmethod
    def generate_thumbnail(image_bytes: bytes, max_size: tuple = (300, 300)) -> bytes:
        """
        Generates a scaled-down thumbnail from raw image bytes.
        Maintains the aspect ratio and exports as PNG (for transparent formats)
        or JPEG.
        """
        try:
            img = Image.open(io.BytesIO(image_bytes))
            
            # Use Pillow's thumbnail operation (maintains aspect ratio)
            img.thumbnail(max_size, Image.Resampling.LANCZOS)
            
            # Save the scaled image to a byte buffer
            output_buffer = io.BytesIO()
            if img.mode in ("RGBA", "LA", "P"):
                # Save transparent formats as PNG
                img.save(output_buffer, format="PNG")
            else:
                # Save opaque formats as JPEG
                img.save(output_buffer, format="JPEG", quality=85)
                
            return output_buffer.getvalue()
        except Exception as e:
            print(f"Thumbnail Generation Error: {e}")
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f"Image thumbnail generation failed: {str(e)}"
            )
