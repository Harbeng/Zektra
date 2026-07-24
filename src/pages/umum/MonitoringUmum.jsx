import { useState } from 'react';
import { Flame, Shield, Trash2, Cross } from 'lucide-react';

// Import sub-komponen
import MonitoringApar from './components/MonitoringApar';
import MonitoringP3K from './components/MonitoringP3K';
import MonitoringApd from './components/MonitoringApd';
import MonitoringLimbah from './components/MonitoringLimbah';

const KATEGORI_OPTIONS = [
  { id: 'APAR', name: 'Monitoring APAR', icon: <Flame size={18}/> },
  { id: 'APD', name: 'Monitoring APD', icon: <Shield size={18}/> },
  { id: 'Limbah', name: 'Monitoring Limbah', icon: <Trash2 size={18}/> },
  { id: 'P3K', name: 'Monitoring P3K', icon: <Cross size={18}/> },
];

export default function MonitoringUmum() {
  const [activeTab, setActiveTab] = useState('APAR');
  const renderActiveComponent = () => {
    switch (activeTab) {
      case 'APAR':
        return <MonitoringApar />;
      case 'APD':
        return <MonitoringApd />;
      case 'Limbah':
        return <MonitoringLimbah />;
      case 'P3K':
        return <MonitoringP3K />;
      default:
        return <MonitoringApar />;
    }
  };

  return (
    <div className="max-w-7xl mx-auto pb-10">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-800">Monitoring Fasilitas K3</h1>
        <p className="text-sm text-gray-500">Pilih kategori fasilitas yang ingin Anda inspeksi</p>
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