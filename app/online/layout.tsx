import type { Metadata } from 'next';
import './online.css';

export const metadata: Metadata = {
  title: 'Robotics Online · mindX',
  description: 'Lộ trình Robotics Online Basic, Advanced và Intensive: học theo buổi, luyện trên sa bàn 3D và chấm điểm theo luật thi.',
};

export default function OnlineLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
