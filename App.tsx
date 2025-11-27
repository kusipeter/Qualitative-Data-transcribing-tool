import React, { useState, useEffect } from 'react';
import { Dashboard } from './components/Dashboard';
import { ProjectDetail } from './components/ProjectDetail';
import { RecordingView } from './components/RecordingView';
import { Project, Recording, ViewState } from './types';
import { getProjects, getRecordings, getRecordingById } from './services/storageService';

const App: React.FC = () => {
  const [viewState, setViewState] = useState<ViewState>(ViewState.DASHBOARD);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [selectedRecordingId, setSelectedRecordingId] = useState<string | null>(null);
  
  const [projects, setProjects] = useState<Project[]>([]);
  const [recordings, setRecordings] = useState<Recording[]>([]);

  useEffect(() => {
    refreshData();
  }, []);

  const refreshData = () => {
    setProjects(getProjects());
    setRecordings(getRecordings());
  };

  const navigateToProject = (id: string) => {
    setSelectedProjectId(id);
    setViewState(ViewState.PROJECT_DETAIL);
  };

  const navigateToRecording = (recording: Recording) => {
    setSelectedRecordingId(recording.id);
    setViewState(ViewState.TRANSCRIPT_EDITOR);
  };

  const navigateBack = () => {
    if (viewState === ViewState.TRANSCRIPT_EDITOR) {
      setViewState(ViewState.PROJECT_DETAIL);
      setSelectedRecordingId(null);
    } else if (viewState === ViewState.PROJECT_DETAIL) {
      setViewState(ViewState.DASHBOARD);
      setSelectedProjectId(null);
    }
  };

  const getActiveProject = () => projects.find(p => p.id === selectedProjectId);
  const getActiveRecording = () => recordings.find(r => r.id === selectedRecordingId);
  const getProjectRecordings = () => recordings.filter(r => r.projectId === selectedProjectId);

  return (
    <div className="min-h-screen bg-gray-50 font-sans text-gray-900">
      {viewState === ViewState.DASHBOARD && (
        <Dashboard 
          projects={projects} 
          recordings={recordings}
          onSelectProject={navigateToProject}
          onRefresh={refreshData}
        />
      )}

      {viewState === ViewState.PROJECT_DETAIL && getActiveProject() && (
        <ProjectDetail 
          project={getActiveProject()!} 
          recordings={getProjectRecordings()}
          onBack={navigateBack}
          onSelectRecording={navigateToRecording}
          onRefresh={refreshData}
        />
      )}

      {viewState === ViewState.TRANSCRIPT_EDITOR && getActiveRecording() && (
        <RecordingView 
          recording={getActiveRecording()!}
          onBack={navigateBack}
          onUpdate={refreshData}
        />
      )}
    </div>
  );
};

export default App;
