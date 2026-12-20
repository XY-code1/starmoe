import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AppProvider } from './ctx';
import Layout from './components/Layout';
import Dashboard from './pages/Dashboard';
import Agent from './pages/Agent';
import Campaigns from './pages/Campaigns';
import Content from './pages/Content';
import Video from './pages/Video';
import Products from './pages/Products';
import Assets from './pages/Assets';
import Analytics from './pages/Analytics';
import Service from './pages/Service';
import Tasks from './pages/Tasks';
import Settings from './pages/Settings';
import Mobile from './pages/Mobile';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/m" element={<Mobile />} />
        <Route
          path="/"
          element={
            <AppProvider>
              <Layout />
            </AppProvider>
          }
        >
          <Route index element={<Dashboard />} />
          <Route path="agent" element={<Agent />} />
          <Route path="campaigns" element={<Campaigns />} />
          <Route path="content" element={<Content />} />
          <Route path="video" element={<Video />} />
          <Route path="products" element={<Products />} />
          <Route path="assets" element={<Assets />} />
          <Route path="analytics" element={<Analytics />} />
          <Route path="service" element={<Service />} />
          <Route path="tasks" element={<Tasks />} />
          <Route path="settings" element={<Settings />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
