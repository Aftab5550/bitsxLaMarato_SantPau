import { createContext, useContext } from 'react'

/** La clau de l'adreça amb què s'ha entrat al portal, o buida si ja s'ha canviat de pantalla. */
export const FirstLocationContext = createContext('default')
export const useFirstLocation = () => useContext(FirstLocationContext)
