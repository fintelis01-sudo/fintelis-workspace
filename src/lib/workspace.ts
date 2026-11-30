
import {
  addDoc,
  collection,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';

import { db } from './firebase';

// Main Fintelis workspace
export const WORKSPACE_ID = 'fintelis-main';

// Data types
export type WorkspaceProject = {
  id: string;
  name: string;
  createdBy: string;
  createdAt: Timestamp | null;
};

export type WorkspaceTower = {
  id: string;
  name: string;
  createdBy: string;
  createdAt: Timestamp | null;
};

// Firestore collection paths
const projectsCollection = collection(
  db,
  'workspaces',
  WORKSPACE_ID,
  'projects'
);

const towersCollection = (projectId: string) =>
  collection(
    db,
    'workspaces',
    WORKSPACE_ID,
    'projects',
    projectId,
    'towers'
  );

// CREATE PROJECT
export async function createProject(
  name: string,
  uid: string
): Promise<string> {
  const cleanName = name.trim();

  if (!cleanName) {
    throw new Error('Project name is required.');
  }

  const docRef = await addDoc(projectsCollection, {
    name: cleanName,
    createdBy: uid,
    createdAt: serverTimestamp(),
  });

  return docRef.id;
}

// GET ALL PROJECTS
export async function getProjects(): Promise<WorkspaceProject[]> {
  const q = query(
    projectsCollection,
    orderBy('createdAt', 'desc')
  );

  const snapshot = await getDocs(q);

  return snapshot.docs.map((item) => ({
    id: item.id,
    name: item.data().name,
    createdBy: item.data().createdBy,
    createdAt: item.data().createdAt ?? null,
  }));
}

// CREATE TOWER
export async function createTower(
  projectId: string,
  name: string,
  uid: string
): Promise<string> {
  const cleanName = name.trim();

  if (!projectId) {
    throw new Error('Project ID is required.');
  }

  if (!cleanName) {
    throw new Error('Tower name is required.');
  }

  const docRef = await addDoc(towersCollection(projectId), {
    name: cleanName,
    createdBy: uid,
    createdAt: serverTimestamp(),
  });

  return docRef.id;
}

// GET TOWERS FOR A PROJECT
export async function getTowers(
  projectId: string
): Promise<WorkspaceTower[]> {
  if (!projectId) {
    throw new Error('Project ID is required.');
  }

  const q = query(
    towersCollection(projectId),
    orderBy('createdAt', 'desc')
  );

  const snapshot = await getDocs(q);

  return snapshot.docs.map((item) => ({
    id: item.id,
    name: item.data().name,
    createdBy: item.data().createdBy,
    createdAt: item.data().createdAt ?? null,
  }));
}
