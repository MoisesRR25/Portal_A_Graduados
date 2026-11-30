import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { API_URL } from './api.config';
import { RespuestaSubidaCv } from '../models/cv.model';

@Injectable({ providedIn: 'root' })
export class CvService {
  private http = inject(HttpClient);
  private url = `${API_URL}/cv`;

  subir(archivo: File) {
    const fd = new FormData();
    fd.append('archivo', archivo);
    return this.http.post<RespuestaSubidaCv>(this.url, fd);
  }

  descargar(idPostulacion: number) {
    return this.http.get(`${this.url}/postulaciones/${idPostulacion}`, {
      responseType: 'blob'
    });
  }

  descargarPropio() {
    return this.http.get(`${this.url}/propio`, {
      responseType: 'blob'
    });
  }

  guardarBlobComoArchivo(blob: Blob, nombreArchivo = 'cv.pdf'): void {
    const urlTemporal = URL.createObjectURL(blob);
    const enlace = document.createElement('a');
    enlace.href = urlTemporal;
    enlace.download = nombreArchivo;
    enlace.click();
    URL.revokeObjectURL(urlTemporal);
  }
}