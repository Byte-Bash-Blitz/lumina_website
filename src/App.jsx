import React, { useState, useEffect, Suspense, lazy } from 'react'
import { BrowserRouter as Router, Routes, Route, useLocation, Navigate } from 'react-router-dom'
import Navbar from './components/Navbar'
import Home from './pages/Home/Home'
import MembersPage from './pages/MembersPage'
import EventsPage from './pages/EventsPage'
import HallOfFame from './pages/HallOfFame'
import LoreWall from './components/LoreWall' // Swapped out HallOfFame for the Lore Wall
import ProjectsPage from './pages/ProjectsPage'
import JoinClanPage from './pages/SupportPage'
import GalleryPage from './pages/GalleryPage'
import MemberProfilePage from './pages/MemberProfilePage'
import RulesPage from './pages/RulesPage'
import ProjectShowcasePage from './pages/ProjectShowcasePage'
import RallyRegistrationPage from './pages/RallyRegistrationPage'
import DynamicCursor from './components/DynamicCursor'

const LuminaCraftPage = lazy(() => import('./pages/LuminaCraftPage'))
const ShowcaseAdminPage = lazy(() => import('./pages/ShowcaseAdminPage'))
const ShowcaseMonumentPage = lazy(() => import('./pages/ShowcaseMonumentPage'))
const ShowcasePassVerifyPage = lazy(() => import('./pages/ShowcasePassVerifyPage'))

const ShowcaseFallback = () => (
  <div className="min-h-screen w-full bg-[#1a1324] flex flex-col items-center justify-center gap-4 text-white">
    <img
      src="/lumina.webp"
      alt="Lumina"
      className="w-16 h-16 object-contain animate-bounce"
      style={{ mixBlendMode: 'lighten' }}
    />
    <p className="text-[10px] uppercase tracking-[0.25em] text-[#f5c2d4]">
      Loading...
    </p>
  </div>
)

function AppLayout({ scrolled }) {
  const location = useLocation()
  const isFullscreenWorld = location.pathname.startsWith('/showcase')

  return (
    <div className="min-h-screen overflow-x-hidden" style={{ cursor: 'none' }}>
      <DynamicCursor />
      <ScrollRestoration />
      {!isFullscreenWorld && <Navbar scrolled={scrolled} />}
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/members" element={<MembersPage />} />
        <Route path="/member/:id" element={<MemberProfilePage />} />
        <Route path="/events" element={<EventsPage />} />
        <Route path="/projects" element={<ProjectsPage />} />

        <Route path="/hall-of-fame" element={<HallOfFame />} />
        <Route path="/Lore-Wall" element={<LoreWall />} />

        <Route path="/events/lumina-radiance-rally/register" element={<RallyRegistrationPage />} />
        <Route path="/events/project-showcase" element={<ProjectShowcasePage />} />
        <Route path="/events/project-showcase/register" element={<Navigate to="/showcase" replace />} />
        <Route
          path="/showcase"
          element={
            <Suspense fallback={<ShowcaseFallback />}>
              <LuminaCraftPage />
            </Suspense>
          }
        />
        <Route
          path="/showcase/admin"
          element={
            <Suspense fallback={<ShowcaseFallback />}>
              <ShowcaseAdminPage />
            </Suspense>
          }
        />
        <Route
          path="/showcase/monument"
          element={
            <Suspense fallback={<ShowcaseFallback />}>
              <ShowcaseMonumentPage />
            </Suspense>
          }
        />
        <Route
          path="/showcase/pass/:passId"
          element={
            <Suspense fallback={<ShowcaseFallback />}>
              <ShowcasePassVerifyPage />
            </Suspense>
          }
        />
        <Route path="/gallery" element={<GalleryPage />} />
        <Route path="/rules" element={<RulesPage />} />
        <Route path="/join" element={<JoinClanPage />} />
      </Routes>
    </div>
  )
}

function ScrollRestoration() {
  const location = useLocation()

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' })
  }, [location.pathname])

  return null
}

function App() {
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 50)
    }
    window.addEventListener('scroll', handleScroll)
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  return (
    <Router>
      <AppLayout scrolled={scrolled} />
    </Router>
  )
}

export default App