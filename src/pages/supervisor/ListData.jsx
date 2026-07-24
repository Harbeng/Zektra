import { useState } from 'react';
import { Database, Flame, Shield, Trash2, Cross, Car } from 'lucide-react';

// Import komponen tab
import TabApar from './components/TabApar';
import TabApd from './components/TabApd';
import TabLimbah from './components/TabLimbah';
import TabP3K from './components/TabP3K';
import TabKendaraan from './components/TabKendaraan';

const TABS = [
  { id: 'APAR', label: 'Data APAR', icon: <Flame size={16}/> },
  { id: 'APD', label: 'Data APD', icon: <Shield size={16}/> },
  { id: 'LIMBAH', label: 'Data Limbah', icon: <Trash2 size={16}/> },
  { id: 'P3K', label: 'Data P3K', icon: <Cross size={16}/> },
  { id: 'KENDARAAN', label: 'Data Kendaraan', icon: <Car size={16}/> },
];

export default function ListData() {
  const [activeTab, setActiveTab] = useState('APAR');

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-10">
      <div>
        <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
          <Database className="text-blue-600" /> Master List Data
        </h1>
        <p className="text-sm text-gray-500">Kelola data inventaris fasilitas K3L Perusahaan</p>
      </div>

      {/* Navigasi Tab */}
      <div className="flex flex-wrap gap-2 bg-white p-2 rounded-2xl shadow-sm border border-gray-100">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold transition-all ${
              activeTab === tab.id ? 'bg-blue-600 text-white shadow-md' : 'text-gray-500 hover:bg-gray-50'
            }`}
          >
            {tab.icon} {tab.label}
          </button>
        ))}
      </div>

      {/* Konten Berdasarkan Tab yang Aktif */}
      <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 min-h-[500px]">
        {activeTab === 'APAR' && <TabApar />}
        {activeTab === 'APD' && <TabApd />}
        {activeTab === 'LIMBAH' && <TabLimbah />}
        {activeTab === 'P3K' && <TabP3K />}
        {activeTab === 'KENDARAAN' && <TabKendaraan />}
      </div>
    </div>
  );
}