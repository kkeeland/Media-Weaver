import { Zap, Image as ImageIcon, Video, Mic, Share2, Layers, Cpu } from "lucide-react";
import bananaImage from "@assets/generated_images/surreal_cyber_banana_artistic_product_shot.png";

export const assets = {
  banana: bananaImage,
};

export interface ReferenceImage {
  id: string;
  url: string;
}

export const initialReferenceImages: ReferenceImage[] = [
  { id: "1341343", url: bananaImage },
  { id: "9872123", url: "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?q=80&w=2564&auto=format&fit=crop" },
];

export const recentProjects = [
  {
    id: 1,
    title: "Cyber Banana Campaign",
    type: "image",
    status: "ready",
    lastEdited: "2 mins ago",
    thumbnail: bananaImage,
  },
  {
    id: 2,
    title: "Neon Product Reveal",
    type: "video",
    status: "processing",
    lastEdited: "1 hour ago",
    thumbnail: "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?q=80&w=2564&auto=format&fit=crop",
  },
  {
    id: 3,
    title: "Voiceover Intro",
    type: "audio",
    status: "draft",
    lastEdited: "3 hours ago",
    thumbnail: null,
  },
];

export const integrations = [
  {
    id: "blotato",
    name: "Blotato",
    description: "Automated social media posting and scheduling.",
    icon: Share2,
    connected: true,
    status: "active",
  },
  {
    id: "nano",
    name: "Nano Banana AI",
    description: "Advanced image generation model.",
    icon: ImageIcon,
    connected: true,
    status: "active",
  },
  {
    id: "veo",
    name: "Google Veo 3.1",
    description: "High-fidelity video generation.",
    icon: Video,
    connected: false,
    status: "inactive",
  },
  {
    id: "elevenlabs",
    name: "ElevenLabs",
    description: "Realistic AI voice synthesis.",
    icon: Mic,
    connected: true,
    status: "active",
  },
];
