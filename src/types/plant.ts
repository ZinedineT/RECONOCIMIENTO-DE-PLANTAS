export interface PlantPrediction {
  className: string;
  probability: number;
}

export interface PlantInfo {
  name: string;
  description: string;
  confidence: number;
}

export interface ModelConfig {
  modelUrl: string;
  metadataUrl: string;
}