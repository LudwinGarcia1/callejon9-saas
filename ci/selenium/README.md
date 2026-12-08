# CAL-28 · Selenium en Jenkins

El Jenkinsfile principal ejecuta el recorrido después de construir las imágenes del commit. El agente `local-agent` necesita Docker con Compose v2, acceso a los registros de imágenes y a PyPI, y memoria compartida suficiente para Chrome. No se necesita una cuenta de restaurante ni un backend de staging: cada build levanta PostgreSQL, API, web y Chrome headless en su propia red, sin publicar puertos. La preparación crea dos restaurantes y abre caja mediante las API del entorno efímero. Al finalizar se eliminan los contenedores, la red y los datos.

Selenium inicia sesión en la web, comprueba el rechazo a un rol incorrecto, abre una mesa, agrega un producto, envía la comanda, marca el producto listo en Cocina y completa el cobro en efectivo hasta que aparece el ticket. Durante el recorrido, otro restaurante inicia sesión con el mismo rol de mesero e intenta leer y enviar a Cocina la comanda ajena. El caso exige un rechazo y comprueba que la comanda original siga intacta. Los selectores usan IDs del formulario, texto y atributos accesibles. Las esperas se basan en condiciones visibles o en el estado de la API.

Si el agente existente todavía no incluye Compose v2, instala el paquete docker-compose-plugin desde el repositorio de Docker configurado por infra/jenkins/provision.sh y comprueba docker compose version como jenkins-agent.

## Evidencia de cierre en Jenkins

1. Ejecutar en Jenkins la rama que se quiere validar con `E2E_INDUCE_FAILURE=false`. Registrar URL del build, SHA y resultado `SUCCESS`. En **Test Result** deben aparecer los ocho pasos en verde.
2. Ejecutar el mismo SHA con `E2E_INDUCE_FAILURE=true`. Registrar URL del build y resultado `FAILURE`. Debe fallar la etapa de Selenium en **Inicio de sesión**, con `CAL28_FALLO_INDUCIDO` en el resultado JUnit. Este control falla después de comprobar que el login real funcionó.
3. Revisar los artefactos del build fallido en `artifacts/selenium/`: `junit.xml`, `captura.png`, `navegador.json`, `paso-fallido.txt` y `services.log`. Si falla la infraestructura antes de iniciar Chrome, revisar `services.log` y la consola del build.
4. Adjuntar ambos builds a CAL-28 y registrar la revisión independiente del PR según `workflow/workflow.md`.

Para una comprobación local sobre Linux con Docker:

```bash
bash scripts/verify-images.sh
E2E_OUTPUT=artifacts/selenium/verde bash ci/selenium/run.sh
E2E_OUTPUT=artifacts/selenium/rojo E2E_INDUCE_FAILURE=true bash ci/selenium/run.sh
```

El último comando debe devolver un código distinto de cero. GitHub Actions ejecuta los mismos controles y conserva sus artefactos para revisar el PR.
