import { Project, Recording } from '../types';

const PROJECTS_KEY = 'qualiscribe_projects';
const RECORDINGS_KEY = 'qualiscribe_recordings';

export const getProjects = (): Project[] => {
  const data = localStorage.getItem(PROJECTS_KEY);
  return data ? JSON.parse(data) : [];
};

export const saveProject = (project: Project): void => {
  const projects = getProjects();
  projects.push(project);
  localStorage.setItem(PROJECTS_KEY, JSON.stringify(projects));
};

export const deleteProject = (id: string): void => {
  const projects = getProjects().filter(p => p.id !== id);
  localStorage.setItem(PROJECTS_KEY, JSON.stringify(projects));
  
  // Cascade delete recordings
  const recordings = getRecordings().filter(r => r.projectId !== id);
  localStorage.setItem(RECORDINGS_KEY, JSON.stringify(recordings));
};

export const getRecordings = (projectId?: string): Recording[] => {
  const data = localStorage.getItem(RECORDINGS_KEY);
  const recordings: Recording[] = data ? JSON.parse(data) : [];
  if (projectId) {
    return recordings.filter(r => r.projectId === projectId);
  }
  return recordings;
};

export const saveRecording = (recording: Recording): void => {
  const recordings = getRecordings();
  const index = recordings.findIndex(r => r.id === recording.id);
  if (index >= 0) {
    recordings[index] = recording;
  } else {
    recordings.push(recording);
  }
  localStorage.setItem(RECORDINGS_KEY, JSON.stringify(recordings));
};

export const getRecordingById = (id: string): Recording | undefined => {
  return getRecordings().find(r => r.id === id);
};
