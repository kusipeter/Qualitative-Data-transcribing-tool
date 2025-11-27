import React, { useState } from 'react';
import { Project, Recording } from '../types';
import { Button } from './Button';
import { v4 as uuidv4 } from 'uuid';
import { saveRecording } from '../services/storageService';

interface ProjectDetailProps {
  project: Project;
  recordings: Recording[];
  onBack: () => void;
  onSelectRecording: (recording: Recording) => void;
  onRefresh: () => void;
}

export const ProjectDetail: React.FC<ProjectDetailProps> = ({ project, recordings, onBack, onSelectRecording, onRefresh }) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [newRecName, setNewRecName] = useState('');

  const handleCreateRecording = () => {
    if (!newRecName.trim()) return;
    const newRec: Recording = {
      id: uuidv4(),
      projectId: project.id,
      name: newRecName,
      date: Date.now(),
      status: 'draft'
    };
    saveRecording(newRec);
    setNewRecName('');
    setIsModalOpen(false);
    onRefresh();
  };

  return (
    <div className="max-w-6xl mx-auto p-8">
      <div className="mb-8">
         <button onClick={onBack} className="text-sm text-gray-500 hover:text-gray-900 mb-4 flex items-center">
            &larr; Back to Dashboard
         </button>
        <div className="flex justify-between items-end">
          <div>
            <span className="text-sm font-semibold tracking-wider text-blue-600 uppercase">{project.type.replace('_', ' ')}</span>
            <h1 className="text-3xl font-bold text-gray-900 mt-1">{project.name}</h1>
          </div>
          <Button onClick={() => setIsModalOpen(true)} icon={<span>+</span>}>
            New Recording
          </Button>
        </div>
      </div>

      {recordings.length === 0 ? (
         <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-12 text-center">
            <p className="text-gray-500 mb-4">No recordings in this project yet.</p>
            <Button variant="secondary" onClick={() => setIsModalOpen(true)}>Add your first recording</Button>
         </div>
      ) : (
        <div className="bg-white shadow-sm border border-gray-200 rounded-lg overflow-hidden">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Name</th>
                <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Date</th>
                <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                <th scope="col" className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {recordings.map((rec) => (
                <tr key={rec.id} className="hover:bg-gray-50 cursor-pointer" onClick={() => onSelectRecording(rec)}>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="text-sm font-medium text-gray-900">{rec.name}</div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="text-sm text-gray-500">{new Date(rec.date).toLocaleDateString()}</div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full 
                      ${rec.status === 'completed' ? 'bg-green-100 text-green-800' : 
                        rec.status === 'transcribing' ? 'bg-yellow-100 text-yellow-800' : 
                        'bg-gray-100 text-gray-800'}`}>
                      {rec.status}
                    </span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                    <span className="text-blue-600 hover:text-blue-900">Open &rarr;</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Add Recording Modal */}
       {isModalOpen && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md shadow-xl">
            <h2 className="text-xl font-bold mb-4">Add Recording Slot</h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700">Recording Name / Participant ID</label>
                <input 
                  type="text" 
                  className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 border p-2"
                  value={newRecName}
                  onChange={(e) => setNewRecName(e.target.value)}
                  placeholder="e.g. Interview P-04"
                  autoFocus
                />
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-3">
              <Button variant="secondary" onClick={() => setIsModalOpen(false)}>Cancel</Button>
              <Button onClick={handleCreateRecording}>Add Slot</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
