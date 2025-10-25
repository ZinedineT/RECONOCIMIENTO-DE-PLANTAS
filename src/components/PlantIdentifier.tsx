import React, { useState, useRef, useEffect } from 'react';
import * as tf from '@tensorflow/tfjs';
import * as tmImage from '@teachablemachine/image';
import { PlantPrediction, PlantInfo } from '../types/plant';
import { plantInfo, PlantType } from '../data/plantInfo';

const PlantIdentifier: React.FC = () => {
  const [model, setModel] = useState<tmImage.CustomMobileNet | null>(null);
  const [predictions, setPredictions] = useState<PlantPrediction[]>([]);
  const [selectedPlant, setSelectedPlant] = useState<PlantInfo | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [isCameraActive, setIsCameraActive] = useState<boolean>(false);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  
  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const photoCanvasRef = useRef<HTMLCanvasElement>(null);

  // Cargar el modelo al montar el componente
  useEffect(() => {
    loadModel();
    
    // Limpiar stream al desmontar
    return () => {
      if (stream) {
        stream.getTracks().forEach(track => track.stop());
      }
    };
  }, []);

  // Efecto para manejar el video cuando el stream cambia
  useEffect(() => {
    if (videoRef.current && stream) {
      videoRef.current.srcObject = stream;
      
      // Esperar a que el video esté listo para reproducir
      videoRef.current.onloadedmetadata = () => {
        videoRef.current?.play().catch(err => {
          console.error('Error reproduciendo video:', err);
          setCameraError('Error al iniciar la cámara');
        });
      };
    }
  }, [stream]);

  const loadModel = async () => {
    try {
      setIsLoading(true);
      setError(null);
      
      const modelURL = '/model/model.json';
      const metadataURL = '/model/metadata.json';
      
      const loadedModel = await tmImage.load(modelURL, metadataURL);
      setModel(loadedModel);
      
      console.log('Modelo cargado exitosamente');
    } catch (err) {
      console.error('Error cargando el modelo:', err);
      setError('Error al cargar el modelo de IA. Asegúrate de que los archivos del modelo estén en la carpeta public/model/');
    } finally {
      setIsLoading(false);
    }
  };

  // Activar cámara
  const startCamera = async () => {
    try {
      setError(null);
      setCameraError(null);
      
      // Detener stream anterior si existe
      if (stream) {
        stream.getTracks().forEach(track => track.stop());
      }

      const mediaStream = await navigator.mediaDevices.getUserMedia({ 
        video: { 
          facingMode: 'environment', // Preferir cámara trasera
          width: { ideal: 1280 },
          height: { ideal: 720 }
        },
        audio: false
      });
      
      setStream(mediaStream);
      setIsCameraActive(true);
      
    } catch (err) {
      console.error('Error accediendo a la cámara:', err);
      const errorMessage = err instanceof Error ? err.message : 'Error desconocido';
      
      if (errorMessage.includes('Permission denied') || errorMessage.includes('NotAllowedError')) {
        setCameraError('Permiso de cámara denegado. Por favor, permite el acceso a la cámara en tu navegador.');
      } else if (errorMessage.includes('NotFoundError') || errorMessage.includes('No video input devices')) {
        setCameraError('No se encontró ninguna cámara disponible.');
      } else {
        setCameraError('No se pudo acceder a la cámara: ' + errorMessage);
      }
    }
  };

  // Tomar foto con la cámara
  const takePhoto = () => {
    if (!videoRef.current || !photoCanvasRef.current) {
      setCameraError('Error: Elementos de cámara no disponibles');
      return;
    }

    const video = videoRef.current;
    const canvas = photoCanvasRef.current;
    const context = canvas.getContext('2d');

    if (!context) {
      setCameraError('Error: No se pudo obtener el contexto del canvas');
      return;
    }

    // Verificar que el video esté listo
    if (video.videoWidth === 0 || video.videoHeight === 0) {
      setCameraError('Error: El video no está listo. Espera un momento e intenta de nuevo.');
      return;
    }

    // Configurar canvas con las dimensiones del video
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    // Dibujar el frame actual del video en el canvas
    context.drawImage(video, 0, 0, canvas.width, canvas.height);

    // Obtener la imagen como data URL para el preview
    const photoDataUrl = canvas.toDataURL('image/jpeg');
    setImagePreview(photoDataUrl);

    // Detener la cámara
    stopCamera();

    // Procesar la imagen tomada
    processImageFromCanvas(canvas);
  };

  // Procesar imagen desde canvas
  const processImageFromCanvas = async (canvas: HTMLCanvasElement) => {
    if (!model) {
      setError('El modelo no está cargado aún');
      return;
    }

    try {
      setIsLoading(true);
      setError(null);
      setSelectedPlant(null);

      // Predecir
      const prediction = await model.predict(canvas);
      setPredictions(prediction);

      // Encontrar la predicción con mayor probabilidad
      const topPrediction = prediction.reduce((prev, current) => 
        prev.probability > current.probability ? prev : current
      );

      // Verificar si la planta está en nuestro diccionario
      const plantName = topPrediction.className as PlantType;
      if (plantInfo[plantName]) {
        setSelectedPlant({
          name: plantName,
          description: plantInfo[plantName],
          confidence: topPrediction.probability
        });
      } else {
        setError(`Planta "${plantName}" no reconocida`);
      }
      
      setIsLoading(false);
    } catch (err) {
      console.error('Error procesando imagen:', err);
      setError('Error al procesar la imagen');
      setIsLoading(false);
    }
  };

  // Detener cámara
  const stopCamera = () => {
    if (stream) {
      stream.getTracks().forEach(track => track.stop());
      setStream(null);
    }
    setIsCameraActive(false);
    setCameraError(null);
  };

  const handleImageUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    // Crear preview de la imagen
    const reader = new FileReader();
    reader.onload = (e) => {
      setImagePreview(e.target?.result as string);
      processImage(file);
    };
    reader.readAsDataURL(file);
  };

  const processImage = async (file: File) => {
    if (!model) {
      setError('El modelo no está cargado aún');
      return;
    }

    try {
      setIsLoading(true);
      setError(null);
      setSelectedPlant(null);

      // Crear elemento imagen
      const img = new Image();
      img.src = URL.createObjectURL(file);
      
      img.onload = async () => {
        // Predecir
        const prediction = await model.predict(img);
        setPredictions(prediction);

        // Encontrar la predicción con mayor probabilidad
        const topPrediction = prediction.reduce((prev, current) => 
          prev.probability > current.probability ? prev : current
        );

        // Verificar si la planta está en nuestro diccionario
        const plantName = topPrediction.className as PlantType;
        if (plantInfo[plantName]) {
          setSelectedPlant({
            name: plantName,
            description: plantInfo[plantName],
            confidence: topPrediction.probability
          });
        } else {
          setError(`Planta "${plantName}" no reconocida`);
        }
        
        setIsLoading(false);
      };

    } catch (err) {
      console.error('Error procesando imagen:', err);
      setError('Error al procesar la imagen');
      setIsLoading(false);
    }
  };

  const handleRetake = () => {
    setImagePreview(null);
    setSelectedPlant(null);
    setPredictions([]);
    setCameraError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const triggerFileInput = () => {
    fileInputRef.current?.click();
  };

  return (
    <div className="plant-identifier">
      <div className="card">
        <h1>Identificador de Plantas 🌿</h1>
        <p>Usa tu cámara o sube una foto de aloe vera, espinaca, maíz o chile picante</p>

        {error && (
          <div className="error-message">
            {error}
          </div>
        )}

        {cameraError && (
          <div className="error-message">
            {cameraError}
          </div>
        )}

        {isLoading && (
          <div className="loading">
            <div className="spinner"></div>
            <p>Analizando imagen...</p>
          </div>
        )}

        {!imagePreview && !isLoading && !isCameraActive && (
          <div className="upload-section">
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleImageUpload}
              accept="image/*"
              style={{ display: 'none' }}
            />
            
            <div className="button-group">
              <button 
                onClick={startCamera}
                className="camera-button"
                disabled={!model}
              >
                📷 Usar Cámara
              </button>
              
              <button 
                onClick={triggerFileInput}
                className="upload-button"
                disabled={!model}
              >
                📸 Subir Foto
              </button>
            </div>
            
            {!model && <p className="model-loading">Cargando modelo...</p>}
          </div>
        )}

        {isCameraActive && (
          <div className="camera-section">
            <div className="camera-preview">
              <video 
                ref={videoRef} 
                autoPlay 
                playsInline
                muted // Importante: algunos navegadores requieren muted para autoplay
                className="camera-video"
              />
              {stream && (
                <div className="camera-status">
                  ✅ Cámara activa - Apunta a una planta y toma foto
                </div>
              )}
            </div>
            
            <div className="camera-controls">
              <button onClick={takePhoto} className="take-photo-button">
                📸 Tomar Foto
              </button>
              <button onClick={stopCamera} className="cancel-button">
                ❌ Cancelar
              </button>
            </div>
          </div>
        )}

        {imagePreview && !isCameraActive && (
          <div className="image-section">
            <div className="image-preview">
              <img src={imagePreview} alt="Preview de la planta" />
            </div>
            <div className="action-buttons">
              <button onClick={handleRetake} className="retake-button">
                🔄 Tomar otra foto
              </button>
            </div>
          </div>
        )}

        {selectedPlant && (
          <div className="result-section">
            <div className="plant-card">
              <h2>🌱 {selectedPlant.name}</h2>
              <p className="description">{selectedPlant.description}</p>
              <div className="confidence">
                <strong>Confianza: </strong>
                {(selectedPlant.confidence * 100).toFixed(2)}%
              </div>
            </div>
          </div>
        )}

        {predictions.length > 0 && (
          <div className="all-predictions">
            <h3>Todas las predicciones:</h3>
            {predictions.map((pred, index) => (
              <div key={index} className="prediction-item">
                <span>{pred.className}: </span>
                <span>{(pred.probability * 100).toFixed(2)}%</span>
              </div>
            ))}
          </div>
        )}

        {/* Canvas oculto para procesar fotos */}
        <canvas 
          ref={photoCanvasRef} 
          style={{ display: 'none' }} 
        />
      </div>
    </div>
  );
};

export default PlantIdentifier;