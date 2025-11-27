import React, { useState } from 'react';
import { Project, Recording } from '../types';
import { Button } from './Button';
import { deleteProject, saveProject, saveRecording } from '../services/storageService';
import { v4 as uuidv4 } from 'uuid';

interface DashboardProps {
  projects: Project[];
  recordings: Recording[];
  onSelectProject: (projectId: string) => void;
  onRefresh: () => void;
}

export const Dashboard: React.FC<DashboardProps> = ({ projects, recordings, onSelectProject, onRefresh }) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [newProjectName, setNewProjectName] = useState('');
  const [newProjectType, setNewProjectType] = useState<Project['type']>('interview');

  const handleCreateProject = () => {
    if (!newProjectName.trim()) return;
    const newProject: Project = {
      id: uuidv4(),
      name: newProjectName,
      description: '',
      created: Date.now(),
      type: newProjectType
    };
    saveProject(newProject);
    setNewProjectName('');
    setIsModalOpen(false);
    onRefresh();
  };

  const handleDelete = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    if(confirm("Are you sure? This will delete all recordings in this project.")) {
      deleteProject(id);
      onRefresh();
    }
  };

  return (
    <div className="max-w-6xl mx-auto p-8">
      <div className="flex justify-between items-center mb-8">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Research Projects</h1>
          <p className="text-gray-500 mt-1">Manage your qualitative studies</p>
        </div>
        <Button onClick={() => setIsModalOpen(true)} icon={<span>+</span>}>
          New Project
        </Button>
      </div>

      {projects.length === 0 ? (
        <div className="text-center py-20 bg-gray-50 rounded-xl border-2 border-dashed border-gray-200">
          <h3 className="text-lg font-medium text-gray-900">No projects yet</h3>
          <p className="mt-2 text-gray-500">Create a project to start transcribing interviews.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {projects.map(project => {
            const projectRecordings = recordings.filter(r => r.projectId === project.id);
            return (
              <div 
                key={project.id} 
                onClick={() => onSelectProject(project.id)}
                className="bg-white rounded-xl shadow-sm border border-gray-200 hover:shadow-md transition-shadow cursor-pointer overflow-hidden group"
              >
                <div className="p-6">
                  <div className="flex justify-between items-start">
                    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium capitalize
                      ${project.type === 'interview' ? 'bg-blue-100 text-blue-800' : 
                        project.type === 'focus_group' ? 'bg-purple-100 text-purple-800' : 
                        'bg-green-100 text-green-800'}`}>
                      {project.type.replace('_', ' ')}
                    </span>
                    <button onClick={(e) => handleDelete(e, project.id)} className="text-gray-400 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity">
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                    </button>
                  </div>
                  <h3 className="mt-4 text-lg font-bold text-gray-900">{project.name}</h3>
                  <div className="mt-4 flex items-center justify-between text-sm text-gray-500">
                    <span>{projectRecordings.length} Recordings</span>
                    <span>{new Date(project.created).toLocaleDateString()}</span>
                  </div>
                </div>
                <div className="bg-gray-50 px-6 py-3 border-t border-gray-100">
                   <span className="text-xs font-medium text-blue-600 group-hover:underline">Open Project &rarr;</span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* New Project Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md shadow-xl">
            <h2 className="text-xl font-bold mb-4">Create New Project</h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700">Project Name</label>
                <input 
                  type="text" 
                  className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 border p-2"
                  value={newProjectName}
                  onChange={(e) => setNewProjectName(e.target.value)}
                  autoFocus
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700">Type</label>
                <select 
                  className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 border p-2"
                  value={newProjectType}
                  onChange={(e) => setNewProjectType(e.target.value as any)}
                >
                  <option value="interview">Interview</option>
                  <option value="focus_group">Focus Group</option>
                  <option value="field_notes">Field Notes</option>
                </select>
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-3">
              <Button variant="secondary" onClick={() => setIsModalOpen(false)}>Cancel</Button>
              <Button onClick={handleCreateProject}>Create Project</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
