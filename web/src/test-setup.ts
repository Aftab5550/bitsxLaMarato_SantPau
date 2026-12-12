import { configure } from '@testing-library/react'

// El segon per defecte no sempre arriba quan tots els fitxers de test arrenquen alhora.
configure({ asyncUtilTimeout: 8000 })
