import { useState } from 'react';
import { Flame, Shield, Trash2, Cross, ClipboardCheck, Car, Badge } from 'lucide-react';

// Import sub-komponen review yang sudah ada
import ReviewMonitoringApar from './components/ReviewMonitoringApar';
import ReviewMonitoringP3K from './components/ReviewMonitoringP3K';
import ReviewMonitoringApd from './components/ReviewMonitoringApd'; 
import ReviewMonitoringKendaraan from './components/ReviewMonitoringKendaraan';
import ReviewMonitoringSatpam from './components/ReviewMonitoringSatpam';
import ReviewMonitoringLimbah from './components/ReviewMonitoringLimbah';

const KATEGORI_OPTIONS = [
  { id: 'APAR', name: 'Review APAR', icon: <Flame size={18}/> },
  { id: 'APD', name: 'Review APD', icon: <Shield size={18}/> },
  { id: 'Limbah', name: 'Review Limbah', icon: <Trash2 size={18}/> },
  { id: 'P3K', name: 'Review P3K', icon: <Cross size={18}/> },
  { id: 'Kendaraan', name: 'Review Kendaraan', icon: <Car size={18}/> },
  { id: 'Satpam', name: 'Review Satpam', icon: <Badge size={18}/> },
];

export default function MonitoringSupervisor() {
  const [activeTab, setActiveTab] = useState('APAR');

  const renderActiveComponent = () => {
    switch (activeTab) {
      case 'APAR':
        return <ReviewMonitoringApar />;
      case 'APD':
        return <ReviewMonitoringApd />;
      case 'Limbah':
        return <ReviewMonitoringLimbah />;
      case 'P3K':
        return <ReviewMonitoringP3K />;
      case 'Kendaraan':
        return <ReviewMonitoringKendaraan />;
      case 'Satpam':
        return <ReviewMonitoringSatpam />;
      default:
        return <ReviewMonitoringApar />;
    }
  };

  return (
    <div className="max-w-[90rem] mx-auto pb-10">
      
      {/* --- HEADER --- */}
      <div className="mb-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
            <ClipboardCheck className="text-blue-600" /> Pusat Review Monitoring K3L
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Pantau, evaluasi, dan ekspor hasil inspeksi fasilitas K3L dari seluruh pelaksana lapangan.
          </p>
        </div>
      </div>

      {/* --- TAB NAVIGATION --- */}
      <div className="flex flex-wrap gap-2 bg-white p-2 rounded-2xl shadow-sm border border-gray-100">
        {KATEGORI_OPTIONS.map((cat) => (
          <button
            key={cat.id}
            onClick={() => setActiveTab(cat.id)}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold transition-all ${
              activeTab === cat.id 
              ? 'bg-blue-600 text-white shadow-md shadow-blue-200' 
              : 'text-gray-500 hover:bg-blue-50 hover:text-blue-600'
            }`}
          >
            {cat.icon} {cat.name}
          </button>
        ))}
      </div>

      {/* --- KONTEN DINAMIS --- */}
      <div className="mt-6">
        {renderActiveComponent()}
      </div>

    </div>
  );
}