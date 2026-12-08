"""Recorrido Selenium de CAL-28 contra el entorno efímero de Compose."""
import http.cookiejar
import json
import os
import secrets
import sys
import time
import traceback
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path
from urllib.parse import urlsplit

from selenium import webdriver
from selenium.common.exceptions import (
    ElementClickInterceptedException,
    StaleElementReferenceException,
    WebDriverException,
)
from selenium.webdriver.common.by import By
from selenium.webdriver.remote.command import Command
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.support.ui import WebDriverWait

BASE = "http://frontend:3000"
API = "http://backend:8080/api/v1"
OUTPUT = Path("/out")
PRODUCT = "Producto Selenium"


class Fixtures:
    def __init__(self):
        self.password = "Qa!" + secrets.token_hex(16)
        self.client = urllib.request.build_opener(
            urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar())
        )

    def request(self, method, path, payload=None):
        data = json.dumps(payload).encode() if payload is not None else None
        request = urllib.request.Request(
            API + path, data=data, method=method, headers={"Content-Type": "application/json"}
        )
        try:
            with self.client.open(request, timeout=20) as response:
                body = response.read()
                return json.loads(body) if body else None
        except urllib.error.HTTPError as error:
            raise AssertionError(f"Preparación: {method} {path} devolvió HTTP {error.code}") from None

    def restaurant(self, slug, number, staff):
        admin = f"admin@{slug}.example.com"
        self.request("POST", "/signup", {
            "restaurantName": f"Restaurante {slug}", "slug": slug, "adminEmail": admin,
            "adminFullName": "Admin Selenium", "password": self.password, "planCode": "PRO",
        })
        self.sign_in(slug, admin)
        for alias, role in staff.items():
            self.request("POST", "/users", {
                "email": self.email(slug, alias), "fullName": f"QA {alias}",
                "role": role, "password": self.password,
            })
        self.request("POST", "/tables", {"number": number, "capacity": 4})

    def sign_in(self, slug, email):
        self.request("POST", "/auth/login", {"slug": slug, "email": email, "password": self.password})

    @staticmethod
    def email(slug, alias):
        return f"{alias}@{slug}.example.com"

    def seed(self):
        self.restaurant("selenium-b", 82, {"mesero": "WAITER"})
        self.restaurant("selenium-a", 41, {"mesero": "WAITER", "cocina": "KITCHEN", "caja": "CASHIER"})
        category = self.request("POST", "/categories", {"name": "Selenium", "sortOrder": 0})
        self.request("POST", "/products", {"name": PRODUCT, "price": 45, "categoryId": category["id"]})
        self.sign_in("selenium-a", self.email("selenium-a", "caja"))
        self.request("POST", "/cash-sessions", {"openingFund": 100})


class Flow:
    def __init__(self, browser, fixtures):
        self.browser = browser
        self.wait = WebDriverWait(browser, 20)
        self.fixtures = fixtures
        self.order_url = None
        self.order_api = None
        self.folio = None

    def go(self, path):
        self.browser.get(BASE + path)

    def click(self, locator, description):
        def click_when_unobstructed(driver):
            try:
                element = EC.element_to_be_clickable(locator)(driver)
                if not element:
                    return False
                element.click()
                return True
            except (ElementClickInterceptedException, StaleElementReferenceException):
                return False

        self.wait.until(click_when_unobstructed, description)

    def button(self, label):
        self.click((By.XPATH, f"//button[normalize-space(.)='{label}']"), f"Botón: {label}")

    def visible(self, selector):
        return self.wait.until(EC.visibility_of_element_located(selector), f"Elemento: {selector}")

    def text(self, label):
        return self.visible((By.XPATH, f"//*[normalize-space(.)='{label}']"))

    def path(self):
        return urlsplit(self.browser.current_url).path

    def login(self, alias, destination, slug="selenium-a"):
        self.go("/login")
        self.browser.delete_all_cookies()
        self.go(f"/login?slug={slug}")
        restaurant = self.visible((By.ID, "slug"))
        assert restaurant.get_attribute("value") == slug, "No se conservó el restaurante de la URL"
        self.visible((By.ID, "email")).send_keys(self.fixtures.email(slug, alias))
        self.visible((By.ID, "password")).send_keys(self.fixtures.password)
        self.button("Ingresar")
        self.wait.until(lambda _: self.path() == destination, f"Ruta del rol: {destination}")

    def login_waiter(self):
        self.login("mesero", "/waiter")
        self.visible((By.XPATH, "//h1[normalize-space(.)='Mesas']"))
        if os.environ.get("E2E_INDUCE_FAILURE") == "true":
            raise AssertionError("CAL28_FALLO_INDUCIDO: el control negativo fuerza un fallo tras validar el login")

    def role(self):
        self.go("/kitchen")
        self.visible((By.ID, "page-access-title"))
        assert self.browser.find_element(By.ID, "page-access-title").text.startswith("No tienes permiso")
        self.go("/waiter")

    def order(self):
        table = (By.XPATH, "//*[@role='button'][.//p[normalize-space(.)='41']]")
        self.click(table, "Mesa 41")
        self.text("Abrir mesa 41")
        self.button("Abrir orden")
        self.wait.until(lambda _: self.path().startswith("/waiter/order/"), "Detalle de la comanda")
        self.order_url = self.path()
        self.order_api = "/api/v1/orders/" + self.order_url.rsplit("/", 1)[-1]
        add_product = (By.CSS_SELECTOR, f'button[aria-label="Agregar {PRODUCT}"]')
        self.click(add_product, PRODUCT)
        self.button("Agregar a la orden")
        self.wait_order("NEW", item_count=1)
        self.folio = self.browser_api(self.order_api)["body"]["folio"]

    def browser_api(self, path, method="GET"):
        return self.browser.execute_async_script("""
            const [path, method, done] = arguments;
            fetch(path, { method }).then(async response => ({
                status: response.status, body: await response.json().catch(() => null)
            })).then(done, error => done({ error: String(error) }));
            """, path, method)

    def wait_order(self, status, item_count=None):
        def matches(_):
            result = self.browser_api(self.order_api)
            order = result.get("body")
            return result.get("status") == 200 and order["status"] == status and (
                item_count is None or len(order["items"]) == item_count
            )

        self.wait.until(matches, f"Comanda en estado {status}")

    def isolates_restaurants(self):
        self.login("mesero", "/waiter", slug="selenium-b")
        self.visible((By.XPATH, "//*[@role='button'][.//p[normalize-space(.)='82']]"))
        assert not self.browser.find_elements(By.XPATH, "//*[@role='button'][.//p[normalize-space(.)='41']]")
        for method, path in (("GET", self.order_api), ("POST", self.order_api + "/send-to-kitchen")):
            result = self.browser_api(path, method)
            assert result.get("status") in (403, 404), f"{method} de otro restaurante: {result.get('status')}"
        self.login("mesero", "/waiter")
        self.go(self.order_url)
        self.wait_order("NEW", item_count=1)

    def kitchen(self):
        self.button("Enviar a cocina")
        self.wait_order("SENT")
        self.login("cocina", "/kitchen")
        card = f"//article[contains(normalize-space(.), '{self.folio}')]"
        self.visible((By.XPATH, f"{card}[contains(normalize-space(.), '{PRODUCT}')]"))
        self.button("Marcar como En preparación")
        self.button("Marcar como Listo")

    def checkout(self):
        self.login("caja", "/cashier")
        order = (By.XPATH, f"//button[@aria-pressed][.//span[contains(normalize-space(.), '{self.folio}')]]")
        row = self.wait.until(EC.element_to_be_clickable(order), self.folio)
        assert "lista" in row.text.casefold(), f"La orden no llegó lista a Caja: {row.text}"
        self.click(order, self.folio)
        self.button("Pago único exacto")
        self.button("Confirmar cobro")
        self.text("Total cobrado")
        self.text("Descargar ticket en PDF")
        self.wait_order("PAID")


def capture(browser, step):
    (OUTPUT / "paso-fallido.txt").write_text(step + "\n", encoding="utf-8")
    if browser is None:
        return
    try:
        browser.save_screenshot(str(OUTPUT / "captura.png"))
    except WebDriverException as error:
        print(f"No se pudo capturar la pantalla: {type(error).__name__}", file=sys.stderr)
    try:
        entries = browser.execute(Command.GET_LOG, {"type": "browser"})["value"]
        (OUTPUT / "navegador.json").write_text(
            json.dumps(entries, ensure_ascii=False, indent=2), encoding="utf-8"
        )
    except WebDriverException as error:
        print(f"No se pudo recuperar la consola: {type(error).__name__}", file=sys.stderr)


def main():
    report = ET.Element("testsuite", name="CAL-28 Selenium")
    fixtures = Fixtures()
    browser = None
    failed = False
    started = time.monotonic()

    def step(name, action):
        print(name, flush=True)
        case = ET.SubElement(report, "testcase", classname="CAL-28", name=name)
        step_started = time.monotonic()
        try:
            action()
        except Exception as error:
            details = traceback.format_exc()
            ET.SubElement(case, "failure", message=str(error), type=type(error).__name__).text = details
            print(details, file=sys.stderr, flush=True)
            capture(browser, name)
            raise
        finally:
            case.set("time", f"{time.monotonic() - step_started:.3f}")

    def start_browser():
        nonlocal browser
        options = webdriver.ChromeOptions()
        options.add_argument("--headless=new")
        options.add_argument("--window-size=1440,1000")
        options.set_capability("goog:loggingPrefs", {"browser": "ALL"})
        browser = webdriver.Remote(command_executor="http://browser:4444", options=options)
        browser.set_page_load_timeout(30)
        browser.set_script_timeout(10)

    try:
        step("Preparar dos restaurantes y roles", fixtures.seed)
        step("Iniciar Chrome headless", start_browser)
        flow = Flow(browser, fixtures)
        step("Inicio de sesión", flow.login_waiter)
        step("Permisos de navegación por rol", flow.role)
        step("Abrir mesa, comanda y agregar producto", flow.order)
        step("Aislamiento entre restaurantes: lectura y escritura", flow.isolates_restaurants)
        step("Enviar comanda y marcar producto listo en Cocina", flow.kitchen)
        step("Cobrar en efectivo y emitir ticket", flow.checkout)
    except Exception:
        failed = True
    finally:
        report.set("tests", str(len(report)))
        report.set("failures", str(int(failed)))
        report.set("time", f"{time.monotonic() - started:.3f}")
        ET.ElementTree(report).write(OUTPUT / "junit.xml", encoding="utf-8", xml_declaration=True)
        if browser is not None:
            try:
                browser.quit()
            except WebDriverException:
                print("Chrome no respondió al cerrar la sesión.", file=sys.stderr)
    return int(failed)


if __name__ == "__main__":
    sys.exit(main())
