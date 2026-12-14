import { Notice } from '@/components/Notice';

export default function HomePage() {
  return (
    <Notice
      title="Scan the QR code on your table"
      message="Point your phone's camera at it to open the restaurant's menu."
    />
  );
}
