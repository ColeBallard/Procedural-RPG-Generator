import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { MotionConfig } from 'motion/react'
import { Tooltip } from 'radix-ui'
import App from './App'
import './styles/global.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
      <Tooltip.Provider delayDuration={250}>
        <App />
      </Tooltip.Provider>
    </MotionConfig>
  </StrictMode>,
)
